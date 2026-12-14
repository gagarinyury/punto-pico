package top.profy.punto.content

import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.pico.spatial.core.ecs.Entity
import com.pico.spatial.core.ecs.TransformComponent
import com.pico.spatial.core.ecs.event.SceneEvents
import com.pico.spatial.core.math.Quat
import com.pico.spatial.core.math.Vector3
import com.pico.spatial.tracking.hmd.HMDTrackingProvider
import com.pico.spatial.ui.foundation.content.SpatialView
import top.profy.punto.engine.CoderClient
import top.profy.punto.engine.DevDrop
import top.profy.punto.engine.JsEngine
import top.profy.punto.engine.Mirror
import top.profy.punto.engine.RoomPlanes
import top.profy.punto.engine.Sounds

private const val SCORE = "score"
private const val CHAT = "chat"
private const val SPATIAL_DATA = "com.picovr.permission.SPATIAL_DATA"

/** The Stage: one root entity at the player's feet; the JS world is stepped and mirrored into it every frame. */
@Composable
fun HomeStage() {
    val context = LocalContext.current.applicationContext
    val root = remember { Entity() }
    // the headset's pose (world space, Full Space only), turned into the root's space: the JS world's camera
    val hmd = remember { HMDTrackingProvider() }
    val mirror = remember { Mirror(root) }
    val drop = remember { DevDrop(context) }
    val sounds = remember { Sounds(context) }
    val coder = remember { CoderClient().also { it.listen() } }
    val room = remember { RoomPlanes() }
    val activity = LocalContext.current as? android.app.Activity
    val holder = remember { arrayOfNulls<JsEngine>(1) }
    val input = remember { FloatArray(7) }
    var frames = 0

    DisposableEffect(Unit) {
        Log.i(JsEngine.TAG, "hmd tracking: ${hmd.start()}")
        // the room's planes need the user's yes (a runtime permission); granted already when developing via adb
        if (activity != null && activity.checkSelfPermission(SPATIAL_DATA) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(arrayOf(SPATIAL_DATA), 7)
        }
        room.start()
        onDispose {
            hmd.stop()
            room.stop()
            mirror.clear()
            sounds.release()
            holder[0]?.close()
            holder[0] = null
        }
    }

    SpatialView(attachments = {
        AttachmentPanel(SCORE) { ScoreBoard() }
        AttachmentPanel(CHAT) { ChatPanel(coder) }
    }) { content, attachments ->
        val board = attachments.entity(SCORE)
        board?.let { root.addChild(it) }
        // the chat stands in front of the player, a little below the eyes
        attachments.entity(CHAT)?.let { chat ->
            root.addChild(chat)
            chat.components[TransformComponent::class.java]?.apply {
                setPosition(Vector3(0.66f, 1.0f, -0.95f))
                scaleBy(0.72f)
            }
        }
        content.addEntity(root)
        content.subscribe(SceneEvents.Update::class.java) { event ->
            try {
                // V8 lives on the thread that steps the scene: made on the first frame, used only here
                val engine = holder[0] ?: JsEngine(context).also { holder[0] = it }
                room.changed(root)?.let { engine.room(it) }
                drop.poll(event.deltaTime)?.let { (name, js) -> engine.run(js, name) }
                drop.pollAsk()?.let { phrase -> askFromDev(coder, phrase) }
                coder.draft.getAndSet(null)?.let { js -> engine.draft(js) }
                if (coder.draftEnded) {
                    coder.draftEnded = false
                    engine.endDraft()
                }
                coder.ready.poll()?.let { game ->
                    val error = engine.run(game.js, game.name)
                    coder.report(game.name, error)
                    if (error.isEmpty()) ChatState.current.value = game.name
                    else if (!game.name.endsWith("r")) {
                        // failed as it loaded: the coder gets the error once and rewrites it
                        ChatState.status.value = "Punto is fixing it…"
                        ChatState.busy.value = true
                        coder.repair(game.name, error) { e ->
                            ChatState.busy.value = false
                            ChatState.status.value = e?.let { "Failed: ${it.take(160)}" } ?: "Done ✓"
                        }
                    }
                }
                val pose = hmd.latestData.hmdPose
                val p = root.convertPositionFrom(pose.position, null)
                val q = root.convertRotationFrom(pose.rotation, null)
                input[0] = p.x; input[1] = p.y; input[2] = p.z
                input[3] = q.x; input[4] = q.y; input[5] = q.z; input[6] = q.w
                val frame = engine.frame(event.deltaTime, input)
                mirror.apply(frame)
                sounds.play(frame)
                (frame["score"] as? Map<*, *>)?.let { score ->
                    if (score["hide"] == true) ScoreState.values.value = emptyList()
                    else {
                        ScoreState.values.value = (score["values"] as List<*>).map { (it as List<*>).let { kv -> kv[0].toString() to kv[1].toString() } }
                        val at = Mirror.floats(score["at"])
                        board?.components?.get(TransformComponent::class.java)?.setPosition(Vector3(at[0], at[1], at[2]))
                    }
                }
                if (++frames % 300 == 1) Log.i(JsEngine.TAG, "head ${input.joinToString { "%.2f".format(it) }}")
            } catch (e: Throwable) {
                Log.e(JsEngine.TAG, "frame failed", e)
            }
        }
    }
}

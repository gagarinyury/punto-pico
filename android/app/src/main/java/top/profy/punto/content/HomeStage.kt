package top.profy.punto.content

import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.pico.spatial.core.ecs.Entity
import com.pico.spatial.core.ecs.event.SceneEvents
import com.pico.spatial.tracking.hmd.HMDTrackingProvider
import com.pico.spatial.ui.foundation.content.SpatialView
import top.profy.punto.engine.DevDrop
import top.profy.punto.engine.JsEngine
import top.profy.punto.engine.Mirror

/** The Stage: one root entity at the player's feet; the JS world is stepped and mirrored into it every frame. */
@Composable
fun HomeStage() {
    val context = LocalContext.current.applicationContext
    val root = remember { Entity() }
    // the headset's pose (world space, Full Space only), turned into the root's space: the JS world's camera
    val hmd = remember { HMDTrackingProvider() }
    val mirror = remember { Mirror(root) }
    val drop = remember { DevDrop(context) }
    val holder = remember { arrayOfNulls<JsEngine>(1) }
    val input = remember { FloatArray(7) }
    var frames = 0

    DisposableEffect(Unit) {
        Log.i(JsEngine.TAG, "hmd tracking: ${hmd.start()}")
        onDispose {
            hmd.stop()
            mirror.clear()
            holder[0]?.close()
            holder[0] = null
        }
    }

    SpatialView { content, _ ->
        content.addEntity(root)
        content.subscribe(SceneEvents.Update::class.java) { event ->
            try {
                // V8 lives on the thread that steps the scene: made on the first frame, used only here
                val engine = holder[0] ?: JsEngine(context).also { holder[0] = it }
                drop.poll(event.deltaTime)?.let { (name, js) -> engine.run(js, name) }
                val pose = hmd.latestData.hmdPose
                val p = root.convertPositionFrom(pose.position, null)
                val q = root.convertRotationFrom(pose.rotation, null)
                input[0] = p.x; input[1] = p.y; input[2] = p.z
                input[3] = q.x; input[4] = q.y; input[5] = q.z; input[6] = q.w
                mirror.apply(engine.frame(event.deltaTime, input))
                if (++frames % 300 == 1) Log.i(JsEngine.TAG, "head ${input.joinToString { "%.2f".format(it) }}")
            } catch (e: Throwable) {
                Log.e(JsEngine.TAG, "frame failed", e)
            }
        }
    }
}

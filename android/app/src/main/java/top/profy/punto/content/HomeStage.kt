package top.profy.punto.content

import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.pico.spatial.core.ecs.Entity
import com.pico.spatial.core.ecs.event.SceneEvents
import com.pico.spatial.ui.foundation.content.SpatialView
import top.profy.punto.engine.JsEngine
import top.profy.punto.engine.Mirror

/** The Stage: one root entity at the player's feet; the JS world is stepped and mirrored into it every frame. */
@Composable
fun HomeStage() {
    val context = LocalContext.current.applicationContext
    val root = remember { Entity() }
    val mirror = remember { Mirror(root) }
    val holder = remember { arrayOfNulls<JsEngine>(1) }

    DisposableEffect(Unit) {
        onDispose {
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
                mirror.apply(engine.frame(event.deltaTime))
            } catch (e: Throwable) {
                Log.e(JsEngine.TAG, "frame failed", e)
            }
        }
    }
}

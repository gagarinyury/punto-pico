package top.profy.punto.engine

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import android.util.Log

/**
 * Plays the sounds a frame asks for (js/src/host/sfx.ts) from the app's assets with SoundPool. A file is loaded on
 * its first play and played as soon as it is ready; later plays are immediate.
 * TODO positional: Spatial SDK object audio for sounds with a point in the room.
 */
class Sounds(private val context: Context) {
    private val pool = SoundPool.Builder()
        .setMaxStreams(16)
        .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        .build()
    private val ids = HashMap<String, Int>()
    private val ready = HashSet<Int>()
    private val waiting = HashMap<Int, Float>()

    init {
        pool.setOnLoadCompleteListener { p, id, status ->
            if (status == 0) {
                ready += id
                waiting.remove(id)?.let { v -> p.play(id, v, v, 1, 0, 1f) }
            }
        }
    }

    fun play(frame: Map<String, Any?>) {
        (frame["sounds"] as? List<*>)?.forEach {
            val s = it as Map<*, *>
            val src = s["src"] as String
            val volume = (s["volume"] as Number).toFloat().coerceIn(0f, 1f)
            val id = ids.getOrPut(src) {
                try {
                    context.assets.openFd(src).use { fd -> pool.load(fd, 1) }
                } catch (e: Exception) {
                    Log.w(JsEngine.TAG, "no sound $src: ${e.message}")
                    -1
                }
            }
            if (id < 0) return@forEach
            if (id in ready) pool.play(id, volume, volume, 1, 0, 1f) else waiting[id] = volume
        }
    }

    fun release() = pool.release()
}

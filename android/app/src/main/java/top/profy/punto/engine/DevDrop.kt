package top.profy.punto.engine

import android.content.Context
import java.io.File

/**
 * Dev loop: `node js/tools/push.mjs <game.ts>` pushes compiled code to the app's files dir;
 * the next frame runs it (checked twice a second). First line: `//name:<name>`.
 */
class DevDrop(context: Context) {
    private val file = File(context.getExternalFilesDir(null), "run.js")
    private val ask = File(context.getExternalFilesDir(null), "ask.txt")
    private var asked = ask.lastModified()
    private var seen = file.lastModified()
    private var wait = 0f

    /** The dropped game, once per push. */
    fun poll(dt: Float): Pair<String, String>? {
        wait -= dt
        if (wait > 0f) return null
        wait = 0.5f
        val modified = file.lastModified()
        if (modified == 0L || modified == seen) return null
        seen = modified
        val js = file.readText()
        val name = js.lineSequence().first().removePrefix("//name:").trim().ifEmpty { "dropped" }
        return name to js
    }

    /** A phrase for the chat, as if typed: `adb push phrase.txt …/files/ask.txt` (checked with poll's rhythm). */
    fun pollAsk(): String? {
        val modified = ask.lastModified()
        if (modified == 0L || modified == asked) return null
        asked = modified
        return ask.readText().trim().ifEmpty { null }
    }
}

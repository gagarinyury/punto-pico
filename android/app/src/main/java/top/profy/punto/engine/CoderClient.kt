package top.profy.punto.engine

import android.util.Log
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentLinkedQueue
import kotlin.concurrent.thread
import org.json.JSONObject

/**
 * Talks to Punto's coder (js/tools/server.mjs on the computer, reached through `adb reverse tcp:8797 tcp:8797`).
 * Calls run on their own thread; finished games wait in [ready] for the frame thread to run them.
 */
class CoderClient(private val base: String = "http://127.0.0.1:8797") {
    data class Game(val name: String, val js: String)

    val ready = ConcurrentLinkedQueue<Game>()

    /** The newest draft of the game being written (only the newest matters), and "the build is over". */
    val draft = java.util.concurrent.atomic.AtomicReference<String?>(null)
    @Volatile var draftEnded = false

    /** Listens to the server's /app-events (drafts) for as long as the app runs; reconnects when it drops. */
    fun listen() = thread(name = "coder-events", isDaemon = true) {
        while (true) {
            try {
                val c = URL("$base/app-events").openConnection() as HttpURLConnection
                c.connectTimeout = 3_000
                c.readTimeout = 0
                c.inputStream.bufferedReader().useLines { lines ->
                    for (line in lines) {
                        if (!line.startsWith("data: ")) continue
                        val event = JSONObject(line.removePrefix("data: "))
                        when (event.optString("t")) {
                            "draft" -> draft.set(event.getString("js"))
                            "end" -> draftEnded = true
                        }
                    }
                }
            } catch (_: Exception) {
            }
            Thread.sleep(2_000)
        }
    }

    fun make(phrase: String, done: (String?) -> Unit) = call("make", JSONObject().put("phrase", phrase), done)
    fun change(name: String, phrase: String, done: (String?) -> Unit) = call("change", JSONObject().put("name", name).put("phrase", phrase), done)
    fun repair(name: String, error: String, done: (String?) -> Unit) = call("repair", JSONObject().put("name", name).put("error", error), done)

    /** Tells the coder server how a game went when it ran here (the remote page shows "in the room"). */
    fun report(name: String, error: String) = thread(name = "coder-ran") {
        try {
            val c = URL("$base/ran").openConnection() as HttpURLConnection
            c.requestMethod = "POST"
            c.doOutput = true
            c.connectTimeout = 3_000
            c.readTimeout = 5_000
            c.setRequestProperty("content-type", "application/json")
            c.outputStream.use { it.write(JSONObject().put("name", name).put("error", error).toString().toByteArray()) }
            c.inputStream.close()
        } catch (e: Exception) {
            Log.w(JsEngine.TAG, "coder report failed: ${e.message}")
        }
    }

    /** [done] gets null when the game is queued, or the error. */
    private fun call(route: String, body: JSONObject, done: (String?) -> Unit) = thread(name = "coder-$route") {
        try {
            val c = URL("$base/$route").openConnection() as HttpURLConnection
            c.requestMethod = "POST"
            c.doOutput = true
            c.connectTimeout = 5_000
            c.readTimeout = 420_000
            c.setRequestProperty("content-type", "application/json")
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            val text = (if (c.responseCode < 400) c.inputStream else c.errorStream).bufferedReader().use { it.readText() }
            val out = JSONObject(text)
            if (out.has("js")) {
                ready += Game(out.getString("name"), out.getString("js"))
                Log.i(JsEngine.TAG, "coder: ${out.getString("name")} in ${out.optLong("ms")} ms")
                done(null)
            } else done(out.optString("error", "HTTP ${c.responseCode}"))
        } catch (e: Exception) {
            Log.w(JsEngine.TAG, "coder $route failed", e)
            done(e.message ?: e.javaClass.simpleName)
        }
    }
}

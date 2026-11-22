package top.profy.punto.engine

import android.content.Context
import android.util.Log
import com.caoccao.javet.interop.V8Host
import com.caoccao.javet.interop.V8Runtime
import com.caoccao.javet.values.reference.V8ValueObject

/**
 * Punto's JS side (assets/punto.js: three.js, Punto's style library, the coder's modules) running in V8 (Javet).
 * Use it from one thread only — the Spatial SDK scene update thread that calls [frame].
 */
class JsEngine(context: Context) : AutoCloseable {
    private val runtime: V8Runtime = V8Host.getV8Instance().createV8Runtime()
    private val punto: V8ValueObject

    init {
        val code = context.assets.open("punto.js").bufferedReader().use { it.readText() }
        val t = System.nanoTime()
        runtime.getExecutor(code).setResourceName("punto.js").executeVoid()
        punto = runtime.globalObject.get("__punto")
        Log.i(TAG, "punto.js loaded in ${(System.nanoTime() - t) / 1_000_000} ms")
    }

    /** Steps the JS world by [dt] seconds and returns what changed (see js/src/host/mirror.ts, FrameOut). */
    fun frame(dt: Float): Map<String, Any?> {
        @Suppress("UNCHECKED_CAST")
        val out = punto.invokeObject<Any>("frame", dt.toDouble()) as Map<String, Any?>
        (out["log"] as? List<*>)?.forEach { Log.i(TAG, "js: $it") }
        return out
    }

    override fun close() {
        punto.close()
        runtime.close()
    }

    companion object {
        const val TAG = "Punto"
    }
}

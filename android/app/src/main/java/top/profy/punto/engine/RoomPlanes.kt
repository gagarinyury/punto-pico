package top.profy.punto.engine

import android.util.Log
import com.pico.spatial.core.ecs.Entity
import com.pico.spatial.sense.base.AnchorUpdate
import com.pico.spatial.sense.plane.PlaneAnchor
import com.pico.spatial.sense.plane.PlaneTrackingManager
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import org.json.JSONArray
import org.json.JSONObject

/**
 * The real room's planes (PICO plane detection: floor, walls, table, sofa, bed…, each with one semantic label), kept
 * up to date from PlaneTrackingManager and handed to the JS side (js/src/host/room.ts) whenever they change.
 * Needs Full Space (the Stage) and the runtime permission com.picovr.permission.SPATIAL_DATA.
 */
class RoomPlanes {
    private val planes = ConcurrentHashMap<UUID, PlaneAnchor>()
    @Volatile private var version = 0
    private var sent = -1

    fun start() {
        try {
            PlaneTrackingManager.subscribeAnchorUpdate { update ->
                when (update.event) {
                    AnchorUpdate.Event.REMOVED -> planes.remove(update.anchor.anchorUUID)
                    else -> planes[update.anchor.anchorUUID] = update.anchor
                }
                version++
            }
            PlaneTrackingManager.start()
            Log.i(JsEngine.TAG, "plane tracking: ${PlaneTrackingManager.state}")
        } catch (e: Throwable) {
            Log.w(JsEngine.TAG, "plane tracking unavailable: ${e.message}")
        }
    }

    fun stop() = try { PlaneTrackingManager.stop() } catch (_: Throwable) {}

    /** The planes in the root's space as JSON, or null when nothing changed since the last call. Main thread. */
    fun changed(root: Entity): String? {
        val v = version
        if (v == sent) return null
        sent = v
        val list = JSONArray()
        for (a in planes.values) {
            val p = root.convertPositionFrom(a.transform.position, null)
            val q = root.convertRotationFrom(a.transform.quaternion, null)
            val verts = JSONArray()
            for (vtx in a.vertices) verts.put(vtx.x.toDouble()).put(vtx.y.toDouble()).put(vtx.z.toDouble())
            list.put(JSONObject()
                .put("id", a.anchorUUID.toString())
                .put("label", a.semantics.name)
                .put("orientation", a.planeOrientation.name)
                .put("size", JSONArray().put(a.boundingBoxSize.x.toDouble()).put(a.boundingBoxSize.y.toDouble()))
                .put("position", JSONArray().put(p.x.toDouble()).put(p.y.toDouble()).put(p.z.toDouble()))
                .put("quaternion", JSONArray().put(q.x.toDouble()).put(q.y.toDouble()).put(q.z.toDouble()).put(q.w.toDouble()))
                .put("vertices", verts))
        }
        return list.toString()
    }
}

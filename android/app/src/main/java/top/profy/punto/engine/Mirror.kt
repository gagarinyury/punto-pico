package top.profy.punto.engine

import android.util.Log
import com.pico.spatial.core.ecs.BoundingBox
import com.pico.spatial.core.ecs.Entity
import com.pico.spatial.core.ecs.ModelComponent
import com.pico.spatial.core.ecs.PortalComponent
import com.pico.spatial.core.ecs.PortalCrossableComponent
import com.pico.spatial.core.ecs.PortalWorldComponent
import com.pico.spatial.core.ecs.TransformComponent
import com.pico.spatial.core.ecs.resource.BlendingMode
import com.pico.spatial.core.ecs.resource.Material
import com.pico.spatial.core.ecs.resource.MaterialCullingMode
import com.pico.spatial.core.ecs.resource.MeshModel
import com.pico.spatial.core.ecs.resource.MeshResource
import com.pico.spatial.core.ecs.resource.PhysicallyBasedMaterial
import com.pico.spatial.core.ecs.resource.PortalMaterial
import com.pico.spatial.core.ecs.resource.UnlitMaterial
import com.pico.spatial.core.math.Color4
import com.pico.spatial.core.math.Quat
import com.pico.spatial.core.math.Vector3

/**
 * The Spatial SDK half of the three.js mirror (js/src/host/mirror.ts): every visible three.js Mesh is one Entity
 * with a ModelComponent under [root]; poses come every frame as world position, rotation and scale.
 * Stage space and three.js space are the same: metres, Y up, the player looking down -Z from the origin at their feet.
 */
class Mirror(private val root: Entity) {
    private val entities = HashMap<Int, Entity>()

    /** The world seen through PICO portals (PortalWorldComponent): a sibling of the portal entities, identity pose. */
    private val portalWorld: Entity by lazy {
        Entity().also {
            it.components.set(TransformComponent())
            it.components.set(PortalWorldComponent())
            root.addChild(it)
        }
    }

    fun apply(frame: Map<String, Any?>) {
        ints(frame["del"]).forEach { id -> entities.remove(id)?.destroy(true) }
        (frame["add"] as? List<*>)?.forEach { add(it as Map<*, *>) }
        (frame["mat"] as? List<*>)?.forEach {
            val m = it as Map<*, *>
            val id = (m["id"] as Number).toInt()
            entities[id]?.components?.get(ModelComponent::class.java)?.let { model ->
                model.materials[0] = material(m["mat"] as Map<*, *>)
            }
        }
        val ids = ints(frame["ids"])
        val xf = floats(frame["xf"])
        for (i in ids.indices) {
            val e = entities[ids[i]] ?: continue
            val o = i * 10
            e.components[TransformComponent::class.java]?.apply {
                setPosition(Vector3(xf[o], xf[o + 1], xf[o + 2]))
                setQuaternion(Quat(xf[o + 3], xf[o + 4], xf[o + 5], xf[o + 6]))
                setScaleVector(Vector3(xf[o + 7], xf[o + 8], xf[o + 9]))
            }
        }
    }

    private fun add(m: Map<*, *>) {
        val id = (m["id"] as Number).toInt()
        val pos = floats(m["pos"])
        val nrm = floats(m["nrm"])
        val col = m["col"]?.let { floats(it) }
        val idx = ints(m["idx"])
        val n = pos.size / 3
        val positions = List(n) { Vector3(pos[it * 3], pos[it * 3 + 1], pos[it * 3 + 2]) }
        val normals = List(n) { Vector3(nrm[it * 3], nrm[it * 3 + 1], nrm[it * 3 + 2]) }
        val colors = col?.let { c -> List(n) { Color4(c[it * 4], c[it * 4 + 1], c[it * 4 + 2], c[it * 4 + 3]) } }
        val mesh = try {
            MeshResource.createWithMeshModel(
                MeshModel(positions, idx.toList(), normals, null, null, null, colors),
                bounds(pos),
                "m$id",
            )
        } catch (e: Exception) {
            Log.e(JsEngine.TAG, "mesh $id ($n vertices) failed", e)
            return
        }
        val entity = Entity()
        val role = m["role"] as? String
        // role 'portal': the mesh is the opening of a PICO portal into [portalWorld]; its three.js material is not used
        entity.components.set(ModelComponent(mesh, if (role == "portal") PortalMaterial() else material(m["mat"] as Map<*, *>)))
        entity.components.set(TransformComponent())
        when (role) {
            "portal" -> {
                entity.components.set(PortalComponent(portalWorld, true, false, true, true))
                root.addChild(entity)
            }
            "world" -> portalWorld.addChild(entity)
            "cross" -> {
                entity.components.set(PortalCrossableComponent())
                portalWorld.addChild(entity)
            }
            else -> root.addChild(entity)
        }
        entities[id] = entity
    }

    private fun material(m: Map<*, *>): Material {
        val transparent = m["transparent"] == true
        val blending = when {
            m["additive"] == true -> BlendingMode.ADD
            transparent -> BlendingMode.TRANSPARENT
            else -> BlendingMode.OPAQUE
        }
        val c = floats(m["color"])
        val opacity = (m["opacity"] as Number).toFloat()
        val cull = when ((m["side"] as Number).toInt()) {
            1 -> MaterialCullingMode.FRONT
            2 -> MaterialCullingMode.NONE
            else -> MaterialCullingMode.BACK
        }
        return if (m["kind"] == "unlit") {
            UnlitMaterial.create(blending).apply {
                setBaseColor(Color4(c[0], c[1], c[2], 1f))
                setOpacity(opacity)
                setCullingMode(cull)
            }
        } else {
            val e = floats(m["emissive"])
            PhysicallyBasedMaterial.create(blending).apply {
                setBaseColor(Color4(c[0], c[1], c[2], 1f))
                setOpacity(opacity)
                setRoughness((m["roughness"] as Number).toFloat())
                setMetallic((m["metalness"] as Number).toFloat())
                if (e[0] + e[1] + e[2] > 0f) setEmissiveColor(Color4(e[0], e[1], e[2], 1f))
                setCullingMode(cull)
            }
        }
    }

    private fun bounds(p: FloatArray): BoundingBox {
        var minX = Float.MAX_VALUE; var minY = Float.MAX_VALUE; var minZ = Float.MAX_VALUE
        var maxX = -Float.MAX_VALUE; var maxY = -Float.MAX_VALUE; var maxZ = -Float.MAX_VALUE
        for (i in p.indices step 3) {
            minX = minOf(minX, p[i]); maxX = maxOf(maxX, p[i])
            minY = minOf(minY, p[i + 1]); maxY = maxOf(maxY, p[i + 1])
            minZ = minOf(minZ, p[i + 2]); maxZ = maxOf(maxZ, p[i + 2])
        }
        return BoundingBox(
            Vector3((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2),
            Vector3((maxX - minX) / 2, (maxY - minY) / 2, (maxZ - minZ) / 2),
        )
    }

    fun clear() {
        entities.values.forEach { it.destroy(true) }
        entities.clear()
    }

    companion object {
        /** Javet hands typed arrays over as primitive arrays, plain arrays as lists. */
        fun floats(v: Any?): FloatArray = when (v) {
            is FloatArray -> v
            is DoubleArray -> FloatArray(v.size) { v[it].toFloat() }
            is IntArray -> FloatArray(v.size) { v[it].toFloat() }
            is List<*> -> FloatArray(v.size) { (v[it] as Number).toFloat() }
            null -> FloatArray(0)
            else -> error("not a float array: ${v.javaClass}")
        }

        fun ints(v: Any?): IntArray = when (v) {
            is IntArray -> v
            is LongArray -> IntArray(v.size) { v[it].toInt() }
            is List<*> -> IntArray(v.size) { (v[it] as Number).toInt() }
            null -> IntArray(0)
            else -> error("not an int array: ${v.javaClass}")
        }
    }
}

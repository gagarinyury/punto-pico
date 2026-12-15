// Mirrors a three.js scene into PICO Spatial SDK entities.
// three.js stays the scene description (Punto's style library and the coder's code use it unchanged);
// the Kotlin side (android/.../engine/Mirror.kt) turns every visible Mesh into an Entity with a ModelComponent.
// One call per frame: Kotlin asks for `frame(dt)` and gets back what changed, as plain arrays.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  InterleavedBufferAttribute,
  Material,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  Scene,
  Vector3,
} from 'three';
import { splitSkinned } from './skinned.js';

/** What Kotlin builds a mesh from. Arrays are flat; indices are always present. */
export interface MeshOut {
  id: number;
  pos: Float32Array;
  nrm: Float32Array;
  /** RGBA per vertex, linear, or null */
  col: Float32Array | null;
  idx: Int32Array;
  mat: MatOut;
  /** PICO portal parts: 'portal' = the opening (PortalMaterial + PortalComponent), 'world' = content seen only through it,
   *  'cross' = content that may also come out into the room (PortalCrossableComponent). Set with userData.puntoPortal / puntoWorld / puntoCrossable. */
  role?: 'portal' | 'world' | 'cross';
}

/** A material in the few words both sides understand. Colours are linear (three's working space). */
export interface MatOut {
  /** 'pbr' for lit materials, 'unlit' for MeshBasicMaterial */
  kind: 'pbr' | 'unlit';
  color: number[];
  emissive: number[];
  roughness: number;
  metalness: number;
  opacity: number;
  transparent: boolean;
  additive: boolean;
  /** 0 front, 1 back, 2 both */
  side: number;
}

export interface FrameOut {
  add: MeshOut[];
  /** material changed on a mesh already sent */
  mat: { id: number; mat: MatOut }[];
  del: Int32Array;
  /** visible meshes this frame and their world pose: 10 floats each — position, quaternion xyzw, scale */
  ids: Int32Array;
  xf: Float32Array;
}

interface Sent {
  id: number;
  geometry: BufferGeometry;
  geometryVersion: number;
  material: Material;
  matKey: string;
}

const sent = new Map<Mesh, Sent>();
let nextId = 1;

const _p = new Vector3();
const _q = new Quaternion();
const _s = new Vector3();
const _m = new Matrix4();

function floats(a: BufferAttribute | InterleavedBufferAttribute, size: number): Float32Array {
  const n = a.count;
  const out = new Float32Array(n * size);
  for (let i = 0; i < n; i++) {
    out[i * size] = a.getX(i);
    if (size > 1) out[i * size + 1] = a.getY(i);
    if (size > 2) out[i * size + 2] = a.getZ(i);
    if (size > 3) out[i * size + 3] = a.itemSize > 3 ? a.getW(i) : 1;
  }
  return out;
}

function geometryOut(source: BufferGeometry, flat: boolean): Omit<MeshOut, 'id' | 'mat'> {
  // flat shading: every face its own normal — split shared vertices first
  let g = source;
  if (flat && g.index) g = g.toNonIndexed();
  if (flat || !g.getAttribute('normal')) {
    if (g === source) g = source.clone();
    g.deleteAttribute('normal');
    g.computeVertexNormals();
  }
  const pos = g.getAttribute('position');
  const color = g.getAttribute('color');
  const index = g.index;
  const idx = index ? Int32Array.from(index.array as ArrayLike<number>) : Int32Array.from({ length: pos.count }, (_, i) => i);
  return {
    pos: floats(pos, 3),
    nrm: floats(g.getAttribute('normal'), 3),
    col: color ? floats(color, 4) : null,
    idx,
  };
}

const _c = new Color();
function matOut(m: Material): MatOut {
  const a = m as any;
  const color = a.color instanceof Color ? a.color : _c.set(0xffffff);
  const emissive = a.emissive instanceof Color ? a.emissive.clone().multiplyScalar(a.emissiveIntensity ?? 1) : _c.set(0);
  return {
    kind: a.isMeshBasicMaterial ? 'unlit' : 'pbr',
    color: [color.r, color.g, color.b],
    emissive: [emissive.r, emissive.g, emissive.b],
    roughness: a.roughness ?? 0.8,
    metalness: a.metalness ?? 0,
    opacity: m.opacity,
    transparent: m.transparent || m.opacity < 1,
    additive: m.blending === 2, // AdditiveBlending
    side: m.side,
  };
}
const keyOf = (o: MatOut) => JSON.stringify(o);

const firstMaterial = (mesh: Mesh): Material => (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material);

function roleOf(mesh: Mesh): MeshOut['role'] {
  if (mesh.userData.puntoPortal) return 'portal';
  for (let p: Object3D | null = mesh; p; p = p.parent) if (p.userData?.puntoCrossable) return 'cross';
  for (let p: Object3D | null = mesh; p; p = p.parent) if (p.userData?.puntoWorld) return 'world';
  return undefined;
}

function isShown(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** Walks the scene and reports what changed since the last call. */
export function mirror(scene: Scene): FrameOut {
  splitSkinned(scene);
  scene.updateMatrixWorld();
  const add: MeshOut[] = [];
  const mat: FrameOut['mat'] = [];
  const del: number[] = [];
  const ids: number[] = [];
  const xf: number[] = [];
  const alive = new Set<Mesh>();

  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || (mesh as any).isSkinnedMesh || !isShown(mesh)) return;
    alive.add(mesh);
    const material = firstMaterial(mesh);
    const out = matOut(material);
    const key = keyOf(out);
    let s = sent.get(mesh);
    const geometryChanged = s && (s.geometry !== mesh.geometry || s.geometryVersion !== geometryVersion(mesh.geometry));
    if (s && (geometryChanged || s.material !== material)) {
      del.push(s.id);
      sent.delete(mesh);
      s = undefined;
    }
    if (!s) {
      s = { id: nextId++, geometry: mesh.geometry, geometryVersion: geometryVersion(mesh.geometry), material, matKey: key };
      sent.set(mesh, s);
      add.push({ id: s.id, mat: out, role: roleOf(mesh), ...geometryOut(mesh.geometry, (material as any).flatShading === true) });
    } else if (s.matKey !== key) {
      s.matKey = key;
      mat.push({ id: s.id, mat: out });
    }
    _m.copy(mesh.matrixWorld).decompose(_p, _q, _s);
    ids.push(s.id);
    xf.push(_p.x, _p.y, _p.z, _q.x, _q.y, _q.z, _q.w, _s.x, _s.y, _s.z);
  });

  for (const [mesh, s] of sent) {
    if (!alive.has(mesh)) {
      del.push(s.id);
      sent.delete(mesh);
    }
  }
  return { add, mat, del: Int32Array.from(del), ids: Int32Array.from(ids), xf: Float32Array.from(xf) };
}

/** Sum of the attribute versions: a geometry whose arrays were rewritten (needsUpdate) is sent again. */
function geometryVersion(g: BufferGeometry): number {
  let v = g.index ? g.index.version : 0;
  for (const name in g.attributes) v += (g.attributes[name] as BufferAttribute).version ?? 0;
  return v;
}

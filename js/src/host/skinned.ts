// Punto's figures (src/punto/style/figures) are one SkinnedMesh each, every vertex bound rigidly to one bone
// (skinWeight [1,0,0,0]). The Spatial SDK mirror draws plain meshes, so a rigid skinned mesh is cut here into one
// mesh per bone, hung on that bone: the figure's animations (walk, wave, strike) then move the parts as ordinary
// transforms. Done once per skinned mesh; the skinned mesh itself is hidden.
import { BufferAttribute, BufferGeometry, Matrix3, Matrix4, Mesh, type Object3D, type SkinnedMesh, Vector3 } from 'three';

const DONE = Symbol('punto.split');
const _v = new Vector3();
const _m = new Matrix4();
const _n = new Matrix3();

function split(skinned: SkinnedMesh): void {
  const g = skinned.geometry;
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const bone = g.getAttribute('skinIndex');
  if (!pos || !bone) return;
  const index = g.index;
  const count = index ? index.count : pos.count;
  const at = (i: number) => (index ? index.getX(i) : i);
  // triangles by the bone of their first corner (rigid: all three share it)
  const byBone = new Map<number, number[]>();
  for (let t = 0; t < count; t += 3) {
    const b = bone.getX(at(t));
    let list = byBone.get(b);
    if (!list) byBone.set(b, (list = []));
    list.push(at(t), at(t + 1), at(t + 2));
  }
  const bones = skinned.skeleton.bones;
  const inverses = skinned.skeleton.boneInverses;
  for (const [b, corners] of byBone) {
    const target: Object3D | undefined = bones[b];
    if (!target) continue;
    // a vertex in the bone's own space: boneInverse × bindMatrix × v
    _m.multiplyMatrices(inverses[b], skinned.bindMatrix);
    _n.getNormalMatrix(_m);
    const p = new Float32Array(corners.length * 3);
    const n = nrm ? new Float32Array(corners.length * 3) : undefined;
    const c = col ? new Float32Array(corners.length * col.itemSize) : undefined;
    corners.forEach((v, i) => {
      _v.fromBufferAttribute(pos, v).applyMatrix4(_m).toArray(p, i * 3);
      if (n && nrm) _v.fromBufferAttribute(nrm, v).applyMatrix3(_n).normalize().toArray(n, i * 3);
      if (c && col) for (let k = 0; k < col.itemSize; k++) c[i * col.itemSize + k] = col.getComponent(v, k);
    });
    const part = new BufferGeometry();
    part.setAttribute('position', new BufferAttribute(p, 3));
    if (n) part.setAttribute('normal', new BufferAttribute(n, 3));
    if (c && col) part.setAttribute('color', new BufferAttribute(c, col.itemSize));
    const mesh = new Mesh(part, skinned.material);
    mesh.name = `${skinned.name || 'skin'}:${target.name}`;
    target.add(mesh);
  }
  skinned.visible = false;
}

/** Cuts every rigid skinned mesh under `root` that has not been cut yet. */
export function splitSkinned(root: Object3D): void {
  root.traverse((o) => {
    const s = o as SkinnedMesh & { [DONE]?: boolean };
    if (!s.isSkinnedMesh || s[DONE]) return;
    s[DONE] = true;
    split(s);
  });
}

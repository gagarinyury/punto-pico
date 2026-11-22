// The real room as the headset knows it: planes with one semantic label each (PICO plane detection — FLOOR, CEILING,
// WALL, DOOR, WINDOW, TABLE, SOFA, CHAIR, BED, CABINET, SCREEN, LAMP, PLANT, WALL_ART, …). Kotlin (RoomPlanes.kt)
// sends the whole list whenever it changes; poses are in the world (Stage) space, vertices in the plane's own space.
import { Quaternion, Vector3 } from './iwsdk.js';

export interface RoomPlane {
  id: string;
  label: string;
  orientation: 'HORIZONTAL_UPWARD' | 'HORIZONTAL_DOWNWARD' | 'VERTICAL' | 'ARBITRARY' | 'UNKNOWN_ORIENTATION';
  size: [number, number];
  position: Vector3;
  quaternion: Quaternion;
  /** the outline, in the plane's own space, flat: x y z x y z … */
  vertices: number[];
  /** the outline in the world, its centre and the direction out of it (into the room) */
  world: Vector3[];
  centre: Vector3;
  normal: Vector3;
}

// PICO hands every plane the same turn (the space's) and draws the plane itself in its outline: some outlines lie in
// x=0, some in z=0, the horizontal ones in y=0 (seen 22.11 in the emulator). So the world outline is position + turn ·
// vertex, and the normal comes from the outline, pointed by the orientation PICO gives.
function worldOf(p: Omit<RoomPlane, 'world' | 'centre' | 'normal'>): Pick<RoomPlane, 'world' | 'centre' | 'normal'> {
  const world: Vector3[] = [];
  for (let i = 0; i + 2 < p.vertices.length; i += 3) {
    world.push(new Vector3(p.vertices[i], p.vertices[i + 1], p.vertices[i + 2]).applyQuaternion(p.quaternion).add(p.position));
  }
  const centre = world.reduce((c, v) => c.add(v), new Vector3()).multiplyScalar(1 / Math.max(1, world.length));
  const normal = new Vector3();
  if (world.length >= 3) normal.crossVectors(world[1].clone().sub(world[0]), world[2].clone().sub(world[0])).normalize();
  if (p.orientation === 'HORIZONTAL_UPWARD' && normal.y < 0) normal.negate();
  if (p.orientation === 'HORIZONTAL_DOWNWARD' && normal.y > 0) normal.negate();
  return { world, centre, normal };
}

let planes: RoomPlane[] = [];
let logged = false;

export function setRoom(json: string): void {
  const raw = JSON.parse(json) as any[];
  planes = raw.map((p) => {
    const base = {
      id: p.id,
      label: p.label,
      orientation: p.orientation,
      size: p.size,
      position: new Vector3().fromArray(p.position),
      quaternion: new Quaternion().fromArray(p.quaternion),
      vertices: p.vertices,
    };
    return { ...base, ...worldOf(base) };
  });
  const counts = planes.reduce<Record<string, number>>((a, p) => ((a[p.label] = (a[p.label] ?? 0) + 1), a), {});
  console.log(`[room] ${planes.length} planes: ${JSON.stringify(counts)}`);
  if (!logged && planes.length) {
    logged = true;
    const f = (v: Vector3) => v.toArray().map((x) => x.toFixed(2)).join(',');
    for (const p of planes.filter((q) => ['FLOOR', 'TABLE', 'BED', 'CHAIR'].includes(q.label) || (q.label === 'WALL' && q.size[0] * q.size[1] > 3))) {
      console.log(`[room] ${p.label} ${p.orientation} ${p.size.map((x) => x.toFixed(2)).join('x')} centre ${f(p.centre)} normal ${f(p.normal)}`);
    }
  }
}

export const roomPlanes = (): readonly RoomPlane[] => planes;

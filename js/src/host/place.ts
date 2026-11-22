// Where a made thing goes, as in Punto's src/place.ts. The real room (walls, floor, tables) comes from the
// Spatial SDK's plane detection once it is wired; until then every place is "in the air in front of the player".
import { Matrix4, Quaternion, Vector3, type World } from './iwsdk.js';

export interface Place {
  point: Vector3;
  normal: Vector3;
  surface: 'wall' | 'floor' | 'table' | 'ceiling' | 'air';
  facing: Quaternion;
  size?: { width: number; depth: number };
}

export interface RoomHit {
  point: Vector3;
  normal: Vector3;
  surface: 'wall' | 'floor' | 'table' | 'ceiling' | 'furniture';
  label?: string;
}

const head = new Vector3();
const look = new Vector3();
const up = new Vector3(0, 1, 0);
let camera: World['camera'] | undefined;

/** A thing's front (+Z) turned toward the player's head, standing upright. */
function towardHead(point: Vector3): Quaternion {
  const to = head.clone().sub(point).setY(0);
  if (to.lengthSq() < 1e-6) to.set(0, 0, 1);
  return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(), to.normalize().negate(), up));
}

/** The spot about `distance` m in front of the player's eyes, a little below them, facing the player. */
export function inFrontOfPlayer(world: World, { distance = 1, below = 0.15 } = {}): Place {
  camera = world.camera;
  world.camera.getWorldPosition(head);
  world.camera.getWorldDirection(look).setY(0);
  if (look.lengthSq() < 1e-6) look.set(0, 0, -1);
  const point = head.clone().addScaledVector(look.normalize(), distance);
  point.y = head.y - below;
  const normal = head.clone().sub(point).setY(0).normalize();
  return { point, normal, surface: 'air', facing: towardHead(point) };
}

/** The spot chosen for the thing being made; in front of the player until the room is known. */
export function wantedPlace(world: World): Promise<Place> {
  return Promise.resolve(inFrontOfPlayer(world));
}

/** Where this hand's ray meets a real surface now (not yet: no room planes). */
export function surfaceHit(_side: 'left' | 'right'): Place | undefined {
  return undefined;
}

/** Raycast against the real room (not yet: no room planes). */
export function roomHit(_world: World, _origin: Vector3, _direction: Vector3, _maxDistance = 15): RoomHit | undefined {
  return undefined;
}

export const playerHead = (): Vector3 => (camera ? camera.getWorldPosition(new Vector3()) : head.clone());

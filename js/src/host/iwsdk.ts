// Stands in for '@iwsdk/core' inside the app: the coder's modules and Punto's style library import three.js
// classes and a little ECS from there. three.js is re-exported as is; World / systems / components are a thin
// shape of IWSDK's API, driven by the frame loop in runtime.ts. Hands, rays and grabbing are filled in by the
// Kotlin side (Spatial SDK gestures) as they are ported — until then the components are markers.
import { Object3D, PerspectiveCamera, Scene } from 'three';

export * from 'three';

type Ctor<T = any> = new (...args: any[]) => T;

/** A component token: IWSDK's components are values passed to addComponent/hasComponent. */
export interface ComponentType {
  readonly id: string;
}
const component = (id: string): ComponentType => ({ id });

export const RayInteractable = component('RayInteractable');
export const DistanceGrabbable = component('DistanceGrabbable');
export const OneHandGrabbable = component('OneHandGrabbable');
export const TwoHandsGrabbable = component('TwoHandsGrabbable');
export const Grabbed = component('Grabbed');
export const Hovered = component('Hovered');
export const Pressed = component('Pressed');
export const Interactable = component('Interactable');
export const PhysicsBody = component('PhysicsBody');
export const PhysicsShape = component('PhysicsShape');
export const DepthOccludable = component('DepthOccludable');
export const MovementMode = { MoveFromTarget: 'MoveFromTarget', MoveTowardsTarget: 'MoveTowardsTarget', MoveAtSource: 'MoveAtSource', RotateAtSource: 'RotateAtSource' } as const;

/** Who is creating things right now: a live feature (live.ts) owns what its setup and its systems make. */
export interface Owner {
  entities: Set<Entity>;
  systems: Set<System>;
}
let owner: Owner | undefined;
export function withOwner<T>(o: Owner | undefined, run: () => T): T {
  const before = owner;
  owner = o;
  try {
    return run();
  } finally {
    owner = before;
  }
}
export const currentOwner = (): Owner | undefined => owner;

let nextEntity = 1;

export class Entity {
  readonly index = nextEntity++;
  readonly components = new Map<string, Record<string, unknown>>();
  active = true;
  constructor(
    readonly world: World,
    public object3D: Object3D | undefined,
  ) {}
  addComponent(c: ComponentType, data: Record<string, unknown> = {}): this {
    this.components.set(c.id, { ...data });
    return this;
  }
  removeComponent(c: ComponentType): this {
    this.components.delete(c.id);
    return this;
  }
  hasComponent(c: ComponentType): boolean {
    return this.components.has(c.id);
  }
  getValue(c: ComponentType, key: string): unknown {
    return this.components.get(c.id)?.[key];
  }
  setValue(c: ComponentType, key: string, value: unknown): void {
    const data = this.components.get(c.id);
    if (data) data[key] = value;
  }
  destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.object3D?.removeFromParent();
    this.world.entities.delete(this);
  }
  /** IWSDK's name for destroy */
  dispose(): void {
    this.destroy();
  }
}

export abstract class System {
  owner?: Owner;
  constructor(readonly world: World) {}
  init?(): void;
  update?(delta: number, time: number): void;
  destroy?(): void;
  get scene(): Scene {
    return this.world.scene;
  }
  get camera(): PerspectiveCamera {
    return this.world.camera;
  }
}

/** IWSDK's `createSystem(queries, config)` returns a base class; here the queries are not needed. */
export function createSystem(_queries: unknown = {}, _config: unknown = {}): Ctor<System> {
  return class extends System {} as unknown as Ctor<System>;
}

export class World {
  readonly scene = new Scene();
  /** the player's head, moved every frame from the headset's pose (runtime.ts) */
  readonly camera = new PerspectiveCamera(90, 1, 0.05, 100);
  readonly entities = new Set<Entity>();
  readonly systems: System[] = [];
  time = 0;

  constructor() {
    this.camera.position.set(0, 1.5, 0);
    this.camera.userData.puntoHost = true; // the host's own: never swept away with a game (live.ts stopGame)
    this.scene.add(this.camera);
  }

  /** IWSDK's player rig: the head is enough here */
  get player(): Object3D {
    return this.scene;
  }

  createTransformEntity(object?: Object3D, options?: Entity | { parent?: Entity; persistent?: boolean }): Entity {
    const o = object ?? new Object3D();
    const parent = options instanceof Entity ? options : options?.parent;
    (parent?.object3D ?? this.scene).add(o);
    const e = new Entity(this, o);
    this.entities.add(e);
    owner?.entities.add(e);
    return e;
  }

  createEntity(): Entity {
    const e = new Entity(this, undefined);
    this.entities.add(e);
    owner?.entities.add(e);
    return e;
  }

  registerSystem(type: Ctor<System>, _options?: unknown): this {
    const s = new type(this);
    s.owner = owner;
    owner?.systems.add(s);
    this.systems.push(s);
    withOwner(s.owner, () => s.init?.());
    return this;
  }

  unregisterSystem(type: Ctor<System>): this {
    for (const s of this.systems.filter((one) => one instanceof type)) this.removeSystem(s);
    return this;
  }

  removeSystem(s: System): void {
    const i = this.systems.indexOf(s);
    if (i < 0) return;
    this.systems.splice(i, 1);
    s.owner?.systems.delete(s);
    try {
      s.destroy?.();
    } catch (e) {
      console.error(e);
    }
  }

  step(delta: number): void {
    this.time += delta;
    for (const s of [...this.systems]) {
      try {
        withOwner(s.owner, () => s.update?.(delta, this.time));
      } catch (e) {
        console.error(e);
      }
    }
  }
}

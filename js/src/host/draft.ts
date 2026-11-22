// The thing being made shows up in the room part by part while the coder is still writing it — Punto's drafts
// (src/draft.ts there, research/notes/STREAM.md), made simpler for PICO. The server sends a draft: the part of the
// file that is whole already, compiled (tools/draft.mjs). A draft is not run as a game: it runs against a stand-in
// world that makes no systems, sounds or score, and what it builds — plain three.js objects — is shown on a stage.
// Each next draft is the same code and a little more: the parts already shown stay (found again by the variable that
// holds them and their place under it), each new part grows in on its place. When the real game runs the stage goes.
//
// A draft may be cut inside an endless loop: Kotlin runs it under a watchdog (JsEngine.draft → terminateExecution).
import { Group, type Object3D, Vector3, type World } from './iwsdk.js';
import * as core from './iwsdk.js';
import * as figures from './figures.js';
import * as place from './place.js';
import { playSound } from './sfx.js';
import * as style from '../punto/style.js';

const APPEAR_S = 0.45;

// ---- stand-ins: anything at all, called, built or read, does nothing and gives more of the same ----
const nothing: any = new Proxy(function () {}, {
  get(_t, prop) {
    if (prop === 'then') return undefined;
    if (prop === Symbol.toPrimitive) return () => 0;
    if (prop === Symbol.iterator) return function* () {};
    if (prop === 'length') return 0;
    if (typeof prop === 'string' && /^is[A-Z]/.test(prop)) return false;
    return nothing;
  },
  set: () => true,
  apply: () => nothing,
  construct: () => nothing,
});

/** An entity of the stand-in world: every method gives it back, its object is the one it was made with. */
function standInEntity(object: Object3D | undefined): any {
  const entity: any = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'object3D') return object;
        if (prop === 'then') return undefined;
        if (prop === 'hasComponent') return () => false;
        return () => entity;
      },
    },
  );
  return entity;
}

interface Outcome {
  roots: Object3D[];
  names: Map<Object3D, string>;
}

/** Runs one draft against a stand-in world; what it gave to the world is the outcome (also when it threw half-way). */
function runDraft(js: string, world: World): Outcome {
  const roots: Object3D[] = [];
  const getters: Record<string, () => unknown>[] = [];
  const scene = new Group();
  const fake: any = new Proxy(
    {
      camera: world.camera,
      scene,
      player: world.scene,
      time: world.time,
      createTransformEntity(object?: Object3D) {
        if (object) roots.push(object);
        return standInEntity(object);
      },
      createEntity: () => standInEntity(undefined),
      registerSystem: () => fake,
      unregisterSystem: () => fake,
    },
    { get: (t: any, prop) => (prop in t ? t[prop] : prop === 'then' ? undefined : nothing) },
  );
  const modules: Record<string, unknown> = {
    '@iwsdk/core': core,
    '../style.js': style,
    '../place.js': place,
    '../figures.js': figures,
    '../sfx.js': { sfx() {}, playSound() {} },
    '../score.js': { showScore() {}, hideScore() {}, scoreHeight: () => 0 },
    '../live.js': {
      feature(_meta: unknown, setup: (w: unknown) => unknown) {
        const result = setup(fake);
        if (result instanceof Promise) result.catch(() => {});
      },
    },
  };
  const meta = {
    url: 'punto://draft',
    hot: { data: {}, accept() {}, prune() {}, dispose() {} },
    draft: (g: Record<string, () => unknown>) => getters.push(g),
    draftInner: (g: Record<string, () => unknown>) => getters.push(g),
  };
  try {
    new Function('require', 'exports', '__meta', js)((name: string) => modules[name] ?? nothing, {}, meta);
  } catch {
    // a draft stops where its code stops making sense: what it built so far is shown
  }
  // what was added to the stand-in scene counts as given to the world too
  for (const child of [...scene.children]) roots.push(child);
  const names = new Map<Object3D, string>();
  for (const g of getters) {
    for (const [name, get] of Object.entries(g)) {
      try {
        const value = get() as Object3D;
        if (value && (value as any).isObject3D && !names.has(value)) names.set(value, name);
      } catch {
        // declared, not yet set
      }
    }
  }
  // a group being filled that its code has not given to the world yet: shown already (Punto did the same), from the
  // variables that hold a thing with no parent
  for (const object of names.keys()) if (!object.parent && !roots.includes(object)) roots.push(object);
  return { roots: [...new Set(roots)], names };
}

interface Part {
  object: Object3D;
  /** its scale as its code gives it (it grows in toward this) */
  scale: Vector3;
  /** 0..1 while it grows in; 1 when it is there */
  t: number;
}

export class DraftStage {
  private stage?: Group;
  private parts = new Map<string, Part>();

  constructor(private readonly world: World) {}

  get active(): boolean {
    return !!this.stage;
  }

  /** The newest draft of the file being written. */
  show(js: string): void {
    const outcome = runDraft(js, this.world);
    if (!outcome.roots.length) return;
    if (!this.stage) {
      this.stage = new Group();
      this.stage.name = 'draft';
      this.stage.userData.puntoHost = true;
      this.world.scene.add(this.stage);
    }
    const seen = new Set<string>();
    let fresh = 0;
    const adopt = (next: Object3D, key: string, parent: Object3D) => {
      seen.add(key);
      let part = this.parts.get(key);
      const alike = part && part.object.type === next.type && (part.object as any).geometry?.type === (next as any).geometry?.type;
      if (!part || !alike) {
        if (part) part.object.removeFromParent();
        part = { object: next, scale: next.scale.clone(), t: (next as any).isMesh ? 0 : 1 };
        if (part.t === 0) {
          fresh++;
          next.scale.setScalar(0.001);
        }
        this.parts.set(key, part);
      } else {
        // the part already shown stays; it takes the place, turn and size its code gives it now
        part.object.position.copy(next.position);
        part.object.quaternion.copy(next.quaternion);
        part.scale.copy(next.scale);
        if (part.t >= 1) part.object.scale.copy(next.scale);
        part.object.visible = next.visible;
      }
      const shown = part.object;
      if (shown.parent !== parent) parent.add(shown);
      // children: by their variable, else by their place among their parent's children
      const kids = [...next.children];
      kids.forEach((child, i) => adopt(child, `${key}/${outcome.names.get(child) ?? `${i}:${child.type}`}`, shown));
      // children of a reused part that the new draft no longer has
      if (shown !== next) for (const child of [...shown.children]) if (![...this.parts.entries()].some(([k, p]) => p.object === child && seen.has(k))) shown.remove(child);
    };
    outcome.roots.forEach((root, i) => adopt(root, outcome.names.get(root) ?? `root${i}`, this.stage!));
    for (const [key, part] of this.parts) {
      if (!seen.has(key) && part.object.parent === this.stage) {
        part.object.removeFromParent();
        this.parts.delete(key);
      }
    }
    console.log(`[draft] ${this.parts.size} parts, ${fresh} new`);
    if (fresh) playSound(this.world, 'audio/kit/pluck.ogg', undefined, 0.35);
  }

  /** Grows the new parts in. */
  update(delta: number): void {
    for (const part of this.parts.values()) {
      if (part.t >= 1) continue;
      part.t = Math.min(1, part.t + delta / APPEAR_S);
      // a soft overshoot, like a part popping into place
      const t = part.t, s = 1.70158;
      const k = 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
      part.object.scale.copy(part.scale).multiplyScalar(Math.max(0.001, k));
    }
  }

  /** The build is over — the real thing is in, or nothing will come. */
  end(): void {
    this.stage?.removeFromParent();
    this.stage = undefined;
    this.parts.clear();
  }
}

// The JS side of Punto on PICO: one World with a three.js scene, stepped and mirrored once a frame.
// Kotlin (engine/JsEngine.kt) loads this bundle into V8 (Javet) and calls `__punto.frame(dt)` from
// the Spatial SDK's SceneEvents.Update.
import { World } from './host/iwsdk.js';
import { type FrameOut, mirror } from './host/mirror.js';
import { probe } from './probe.js';

const logs: string[] = [];
const say =
  (level: string) =>
  (...args: unknown[]) =>
    logs.push(`${level} ${args.map((a) => (typeof a === 'string' ? a : safe(a))).join(' ')}`);
function safe(a: unknown): string {
  try {
    return a instanceof Error ? `${a.message}\n${a.stack}` : JSON.stringify(a);
  } catch {
    return String(a);
  }
}
(globalThis as any).console = { log: say('I'), info: say('I'), debug: say('D'), warn: say('W'), error: say('E') };
(globalThis as any).self ??= globalThis;
(globalThis as any).window ??= globalThis;

export const world = new World();

let started = false;
function frame(dt: number): FrameOut & { log: string[] } {
  try {
    if (!started) {
      started = true;
      probe(world);
    }
    world.step(dt);
  } catch (e) {
    console.error(e);
  }
  const out = mirror(world.scene);
  return { ...out, log: logs.splice(0) };
}

(globalThis as any).__punto = { frame };

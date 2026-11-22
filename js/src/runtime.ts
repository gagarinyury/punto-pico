// The JS side of Punto on PICO: one World with a three.js scene, stepped and mirrored once a frame.
// Kotlin (engine/JsEngine.kt) loads this bundle into V8 (Javet) and calls:
//   __punto.frame(dt, input)  — every SceneEvents.Update; input: head pose [x y z qx qy qz qw]
//   __punto.run(js, name)     — a made game, compiled to CommonJS by the server (or tools/push.mjs)
import './host/timers.js';
import { DraftStage } from './host/draft.js';
import { World } from './host/iwsdk.js';
import { runGame, startLive, stopGame } from './host/live.js';
import { type FrameOut, mirror } from './host/mirror.js';
import { missingModules, requireHost } from './host/modules.js';
import { setRoom } from './host/room.js';
import { takeScore } from './host/score.js';
import { takeSounds } from './host/sfx.js';
import { tickTimers } from './host/timers.js';

const logs: string[] = [];
const say =
  (level: string) =>
  (...args: unknown[]) =>
    logs.push(`${level} ${args.map((a) => (typeof a === 'string' ? a : safe(a))).join(' ')}`);
function safe(a: unknown): string {
  if (a instanceof Error) return `${a.message}\n${a.stack ?? ''}`;
  try {
    return JSON.stringify(a);
  } catch {
    return String(a);
  }
}
(globalThis as any).console = { log: say('I'), info: say('I'), debug: say('D'), warn: say('W'), error: say('E') };
(globalThis as any).self ??= globalThis;
(globalThis as any).window ??= globalThis;

export const world = new World();
startLive(world);
const drafts = new DraftStage(world);

function frame(dt: number, input?: ArrayLike<number>) {
  if (input && input.length >= 7) {
    world.camera.position.set(input[0], input[1], input[2]);
    world.camera.quaternion.set(input[3], input[4], input[5], input[6]);
  }
  tickTimers(dt);
  world.step(dt);
  drafts.update(dt);
  const out = mirror(world.scene);
  const score = takeScore(); // undefined: no change (the key is left out), null: hide the board
  return { ...out, sounds: takeSounds(), ...(score !== undefined && { score: score ?? { hide: true } }), log: logs.splice(0) };
}

/** Runs a made game; returns '' or the error, so Kotlin (and later the server's repair) can hear it. */
function run(js: string, name: string): string {
  const missing = missingModules(js);
  if (missing.length) return `missing host modules: ${missing.join(', ')}`;
  drafts.end(); // the real thing comes in place of its draft
  try {
    runGame(js, name, requireHost);
    return '';
  } catch (e) {
    console.error(e);
    stopGame();
    return e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e);
  }
}

/** A draft of the game being written (the server's tools/draft.mjs): shown part by part, never run as a game. */
function draft(js: string): void {
  drafts.show(js);
}

(globalThis as any).__punto = { frame, run, draft, room: setRoom, endDraft: () => drafts.end(), stop: stopGame };

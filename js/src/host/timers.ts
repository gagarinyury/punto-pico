// Bare V8 has no event loop: setTimeout / setInterval / requestAnimationFrame / performance.now are kept here
// and fired by the frame loop (runtime.ts → tickTimers) at the headset's frame rate.
interface Timer {
  id: number;
  at: number;
  every?: number;
  run: (...args: unknown[]) => void;
  args: unknown[];
}

let now = 0;
let nextId = 1;
const timers = new Map<number, Timer>();
let frameCallbacks: ((t: number) => void)[] = [];

const g = globalThis as any;
g.performance ??= { now: () => now };
g.setTimeout = (run: (...a: unknown[]) => void, ms = 0, ...args: unknown[]) => {
  const id = nextId++;
  timers.set(id, { id, at: now + Math.max(0, ms), run, args });
  return id;
};
g.setInterval = (run: (...a: unknown[]) => void, ms = 0, ...args: unknown[]) => {
  const id = nextId++;
  timers.set(id, { id, at: now + Math.max(1, ms), every: Math.max(1, ms), run, args });
  return id;
};
g.clearTimeout = g.clearInterval = (id: number) => timers.delete(id);
g.requestAnimationFrame = (run: (t: number) => void) => {
  frameCallbacks.push(run);
  return frameCallbacks.length;
};
g.cancelAnimationFrame = () => {};
g.queueMicrotask ??= (run: () => void) => Promise.resolve().then(run);

/** Advances the clock by `dt` seconds and runs what is due. */
export function tickTimers(dt: number): void {
  now += dt * 1000;
  const due = [...timers.values()].filter((t) => t.at <= now).sort((a, b) => a.at - b.at);
  for (const t of due) {
    if (t.every) t.at += t.every;
    else timers.delete(t.id);
    try {
      t.run(...t.args);
    } catch (e) {
      console.error(e);
    }
  }
  const frames = frameCallbacks;
  frameCallbacks = [];
  for (const run of frames) {
    try {
      run(now);
    } catch (e) {
      console.error(e);
    }
  }
}

/** Forgets every timer and frame callback: a game is being unloaded (the host itself uses none). */
export function clearTimers(): number {
  const n = timers.size + frameCallbacks.length;
  timers.clear();
  frameCallbacks = [];
  return n;
}

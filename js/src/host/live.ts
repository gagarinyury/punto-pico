// Live features, as in Punto's src/live.ts: a made game arrives as compiled code (the server's sucrase
// CommonJS, `import.meta` → `__meta`), runs `feature(import.meta, setup)`, and everything its setup and its systems
// create is removed when the next version replaces it. Imports are answered from the host modules (modules.ts).
import { type Owner, withOwner, type World } from './iwsdk.js';

type Setup = (world: World) => void | (() => void) | Promise<void | (() => void)>;

interface Meta {
  url: string;
  hot: { data: Record<string, unknown>; accept(): void; prune(): void; dispose(undo: () => void): void };
}

let world: World | undefined;
/** host modules that keep state for the running game (the score board) clear it here */
const onStop: (() => void)[] = [];
export function whenGameStops(run: () => void): void {
  onStop.push(run);
}
/** the game being run: its owner scope and how to undo it */
let current: { name: string; owner: Owner; undo: (() => void)[] } | undefined;

export function startLive(w: World): void {
  world = w;
}

/** Called by a feature module: runs its setup in the live world, owning what it makes. */
export function feature(meta: Meta | undefined, setup: Setup): void {
  if (!world) throw new Error('[live] feature() before startLive');
  const w = world;
  const scope = current;
  const owner = scope?.owner ?? { entities: new Set(), systems: new Set() };
  const result = withOwner(owner, () => setup(w));
  const keep = (cleanup: unknown) => {
    if (typeof cleanup === 'function') scope?.undo.push(cleanup as () => void);
  };
  if (result instanceof Promise) {
    result.then(keep, (e) => console.error(`[live] ${scope?.name}: async setup failed`, e));
  } else keep(result);
  meta?.hot?.dispose?.(() => {});
}

/** Takes the running game out of the scene: its cleanups, systems and entities. */
export function stopGame(): void {
  const game = current;
  current = undefined;
  if (!game || !world) return;
  for (const undo of game.undo.reverse()) {
    try {
      undo();
    } catch (e) {
      console.error(e);
    }
  }
  for (const s of [...game.owner.systems]) world.removeSystem(s);
  for (const e of game.owner.entities) e.destroy();
  for (const run of onStop) run();
  console.log(`[live] stopped ${game.name}`);
}

/** Runs a compiled game, replacing the previous one. Throws what its top level throws. */
export function runGame(js: string, name: string, require: (module: string) => unknown): void {
  stopGame();
  current = { name, owner: { entities: new Set(), systems: new Set() }, undo: [] };
  const meta: Meta = {
    url: `punto://features/${name}.ts`,
    hot: { data: {}, accept() {}, prune() {}, dispose() {} },
  };
  const owner = current.owner;
  withOwner(owner, () => new Function('require', 'exports', '__meta', js)(require, {}, meta));
  console.log(`[live] running ${name}: ${owner.entities.size} entities, ${owner.systems.size} systems`);
}

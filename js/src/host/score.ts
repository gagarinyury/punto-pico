// The game's numbers — score, wave, lives, time — on one board, as in Punto's src/score.ts. A game only says them:
//
//   showScore(world, { Score: 12 });
//   showScore(world, { Score: 12, Wave: 3, Lives: 2 });     // call again whenever a number changes
//
// Do not build a score panel of your own. Here the board is a SpatialUI panel (Kotlin, content/ScoreBoard.kt);
// it hangs where Punto stands, or above the game's first place in front of the player.
import { Vector3, type World } from './iwsdk.js';
import { whenGameStops } from './live.js';
import { inFrontOfPlayer } from './place.js';

export interface ScoreOut {
  values: [string, string][];
  at: number[];
}
let shown: Record<string, number | string> | undefined;
let at: Vector3 | undefined;
let changed = false;

/** Where the board hangs (Punto's head when Punto is in the room). */
export function setScoreAnchor(point: Vector3 | undefined): void {
  at = point?.clone();
  changed = true;
}

/** Shows the game's numbers: `{ Score: 12, Wave: 3 }`, up to four, short English labels. */
export function showScore(world: World, values: Record<string, number | string>): void {
  if (!at) {
    const spot = inFrontOfPlayer(world, { distance: 1.3, below: -0.35 });
    at = spot.point;
  }
  shown = { ...values };
  changed = true;
}

/** Takes the board away (a game going does it by itself). */
export function hideScore(): void {
  if (!shown) return;
  shown = undefined;
  changed = true;
}

/** The board's height, metres (things that stand under it keep clear). */
export function scoreHeight(): number {
  return shown ? 0.16 : 0;
}

whenGameStops(() => {
  hideScore();
  at = undefined;
});

/** What changed on the board since the last frame: the board, null to hide it, undefined for no change. */
export function takeScore(): ScoreOut | null | undefined {
  if (!changed) return undefined;
  changed = false;
  if (!shown || !at) return null;
  return { values: Object.entries(shown).slice(0, 4).map(([k, v]) => [k, String(v)]), at: [at.x, at.y, at.z] };
}

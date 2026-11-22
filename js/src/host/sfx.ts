// Sound effects from the CC0 library (Kenney), as in Punto's src/sfx.ts — same names, same calls:
//
//   sfx(world, 'impactSoft_heavy', point);          // heard from the point
//   sfx(world, 'jingles_NES', undefined, 0.6);      // heard everywhere
//   playSound(world, './audio/kit/tick.ogg', point) // one file by its path
//
// Here a sound is a line in the frame's output; Kotlin (engine/Sounds.kt) plays the file from the app's assets.
import type { Vector3, World } from './iwsdk.js';
import groups from '../../../android/app/src/main/assets/audio/kenney/index.json';

const BASE = 'audio/kenney/';
export interface SoundOut {
  /** asset path */
  src: string;
  volume: number;
  /** where in the room, or null: everywhere */
  at: number[] | null;
}
const queue: SoundOut[] = [];
export const takeSounds = (): SoundOut[] => queue.splice(0);

// one sound name at most once per 80 ms: a game stuck in a loop must not drum (Punto, 17.11)
const MIN_GAP_MS = 80;
const lastPlayed = new Map<string, number>();
function tooSoon(key: string): boolean {
  const now = performance.now();
  if (now - (lastPlayed.get(key) ?? -Infinity) < MIN_GAP_MS) return true;
  lastPlayed.set(key, now);
  return false;
}

/** Plays a sound file once, at a point in the room if given, otherwise everywhere. */
export function playSound(_world: World, src: string, at?: { x: number; y: number; z: number }, volume = 0.8): void {
  const path = src.replace(/^\.?\//, '');
  if (tooSoon(`file:${path}`)) return;
  queue.push({ src: path, volume, at: at ? [at.x, at.y, at.z] : null });
}

/** Plays one variant of a sound group, at a point in the room if given. */
export function sfx(world: World, group: string, at?: Vector3, volume = 0.8): void {
  if (tooSoon(`group:${group}`)) return;
  const all = groups as Record<string, string[]>;
  // a group that is not there: the nearest of its family (impactSoft_light → impactSoft_medium)
  const family = group.split('_')[0];
  const files = all[group] ?? all[`${family}_medium`] ?? Object.entries(all).find(([name]) => name.split('_')[0] === family)?.[1];
  if (!files) {
    console.warn(`[sfx] no sound "${group}"`);
    return;
  }
  playSound(world, BASE + files[Math.floor(Math.random() * files.length)], at, volume);
}

// What a made game may import, by the name it uses (it lives at src/features/<name>.ts in Punto).
// Modules not ported yet are missing on purpose: the game fails loudly and the server's repair loop rewrites it.
import * as core from './iwsdk.js';
import * as figures from './figures.js';
import * as live from './live.js';
import * as place from './place.js';
import * as room from './room.js';
import * as score from './score.js';
import * as sfx from './sfx.js';
import * as style from '../punto/style.js';

const table = new Map<string, unknown>([
  ['@iwsdk/core', core],
  ['../live.js', live],
  ['../place.js', place],
  ['../room.js', room],
  ['../style.js', style],
  ['../score.js', score],
  ['../sfx.js', sfx],
  ['../figures.js', figures],
]);

export function requireHost(name: string): unknown {
  const m = table.get(name);
  if (!m) throw new Error(`a game asked for a module Punto on PICO does not have yet: ${name}`);
  return m;
}

/** The modules a compiled game asks for that are missing here. */
export function missingModules(js: string): string[] {
  return [...js.matchAll(/require\('([^']+)'\)/g)].map((m) => m[1]).filter((name) => !table.has(name));
}

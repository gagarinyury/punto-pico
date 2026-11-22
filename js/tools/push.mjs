// Dev loop: compiles a game file the way Punto's server does (tools/compile.mjs: sucrase, import.meta → __meta)
// and hands it to the running app on the emulator: adb push → the app picks it up on the next frame.
//   node tools/push.mjs ../samples/thing.ts [--device emulator-5554] [--out file.js]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { transform } from 'sucrase';

export const compileGame = (source) =>
  transform(source.replaceAll('import.meta', '__meta'), { transforms: ['typescript', 'imports'] }).code;

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
if (!file) throw new Error('usage: node tools/push.mjs <game.ts> [--device serial] [--out file.js]');
const js = compileGame(readFileSync(file, 'utf8'));
const name = basename(file, '.ts');
const out = opt('--out');
if (out) {
  writeFileSync(out, js);
} else {
  const tmp = `/tmp/punto-${name}.js`;
  writeFileSync(tmp, `//name:${name}\n${js}`);
  const adb = `${process.env.ANDROID_HOME}/platform-tools/adb`;
  execFileSync(adb, ['-s', opt('--device', 'emulator-5554'), 'push', tmp, '/sdcard/Android/data/top.profy.punto/files/run.js'], { stdio: 'inherit' });
}

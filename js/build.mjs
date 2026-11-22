// Bundles the JS side into one file for the app's assets. '@iwsdk/core' resolves to our stand-in.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

await build({
  entryPoints: [here('src/runtime.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  alias: { '@iwsdk/core': here('src/host/iwsdk.ts') },
  outfile: here('../android/app/src/main/assets/punto.js'),
  sourcemap: false,
  minify: false,
  logLevel: 'info',
});

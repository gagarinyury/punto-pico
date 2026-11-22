// Punto's coder as a tiny local server for the app's chat panel (dev: the emulator reaches it through
// `adb reverse tcp:8797 tcp:8797`, so the app always calls http://127.0.0.1:8797).
//
//   POST /make   { phrase }                → { name, js, ms } | { error }
//   POST /repair { name, error }           → the same game rewritten after it failed in the app
//   POST /change { name, phrase }          → the running game changed ("make it bigger")
//
// The coder is tools/coder.mjs on the Claude subscription (CODER_BACKEND=claude), writing into src/features and
// type-checking against the PICO host. One job at a time.
//   node tools/server.mjs [--port 8797]
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { compileGame } from './compile.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1] : 8797);
let busy = false;
let count = 0;

/** Runs the coder; resolves with the file it wrote, or rejects with what went wrong. */
function coder(name, phrase, extra = {}) {
  const env = { ...process.env, CODER_BACKEND: 'claude', CODER_DIR: 'src/features', ...extra };
  return new Promise((resolve, reject) => {
    execFile('node', ['tools/coder.mjs', name, phrase], { cwd: ROOT, env, timeout: 400_000, maxBuffer: 16 << 20 }, (error, stdout, stderr) => {
      const log = `${stdout}${stderr}`;
      console.log(log.trim().split('\n').slice(-6).map((l) => `  ${l}`).join('\n'));
      const file = `${ROOT}src/features/${name}.ts`;
      if (error || !/clean/.test(log) || !existsSync(file)) return reject(new Error(log.trim().split('\n').slice(-3).join(' ').slice(0, 400) || String(error)));
      resolve(readFileSync(file, 'utf8'));
    });
  });
}

const routes = {
  async make({ phrase }) {
    if (typeof phrase !== 'string' || !phrase.trim()) throw new Error('phrase: empty');
    const name = `made${++count}`;
    return { name, js: compileGame(await coder(name, phrase.trim())) };
  },
  async change({ name, phrase }) {
    const base = `${ROOT}src/features/${name}.ts`;
    if (!existsSync(base)) throw new Error(`no game ${name}`);
    const next = `made${++count}`;
    return { name: next, js: compileGame(await coder(next, phrase, { CODER_BASE: base, CODER_CHANGE: phrase })) };
  },
  async repair({ name, error }) {
    const base = `${ROOT}src/features/${name}.ts`;
    if (!existsSync(base)) throw new Error(`no game ${name}`);
    const next = `made${++count}`;
    return { name: next, js: compileGame(await coder(next, 'repair', { CODER_BASE: base, CODER_ERROR: String(error).slice(0, 4000) })) };
  },
};

createServer(async (req, res) => {
  const route = routes[req.url?.replace(/^\//, '') ?? ''];
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST' || !route) return send(404, { error: 'not found' });
  if (busy) return send(409, { error: 'Punto is already making something' });
  let raw = '';
  for await (const chunk of req) raw += chunk;
  busy = true;
  const started = Date.now();
  try {
    const body = JSON.parse(raw || '{}');
    console.log(`${new Date().toISOString().slice(11, 19)} ${req.url} ${JSON.stringify(body).slice(0, 160)}`);
    const out = await route(body);
    send(200, { ...out, ms: Date.now() - started });
    console.log(`  → ${out.name} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } catch (error) {
    console.log(`  ✗ ${error.message}`);
    send(500, { error: error.message, ms: Date.now() - started });
  } finally {
    busy = false;
  }
}).listen(PORT, () => console.log(`Punto coder server on :${PORT} (claude -p, subscription)`));

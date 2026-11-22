// Punto's coder as a tiny local server for the app's chat panel (dev: the emulator reaches it through
// `adb reverse tcp:8797 tcp:8797`, so the app always calls http://127.0.0.1:8797).
//
//   POST /make   { phrase }                → { name, js, ms } | { error }
//   POST /repair { name, error }           → the same game rewritten after it failed in the app
//   POST /change { name, phrase }          → the running game changed ("make it bigger")
//   GET  /        the remote page (remote.html), GET /events its live feed, POST /ask a phrase for the app,
//   POST /ran     the app: how the game went when it ran
//
// The coder is tools/coder.mjs on the Claude subscription (CODER_BACKEND=claude), writing into src/features and
// type-checking against the PICO host. One job at a time.
//   node tools/server.mjs [--port 8797]
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { compileGame } from './compile.mjs';
import { codeOf, draftOf } from './draft.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1] : 8797);
let busy = false;
// The coder's model, chosen on the remote page (Sonnet by default; Haiku is ~20x cheaper on the API, here both are
// the Claude subscription). Applies to the next job, from the page and from the app's own chat alike.
const MODELS = { sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5' };
let coderModel = 'sonnet';
// game names stay unique across restarts of this server: the coder's files in src/features are kept
const nextName = () => `made_${Date.now().toString(36)}`;

// The remote page listens on GET /events (server-sent events): what the coder does, as it does it.
const listeners = new Set();
function broadcast(event) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of listeners) res.write(line);
}
// The app listens on GET /app-events: drafts of the game being written, to show it growing part by part
// (tools/draft.mjs, js/src/host/draft.ts — Punto's drafts).
const apps = new Set();
function toApp(event) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of apps) res.write(line);
}

/** Runs the coder; resolves with the file it wrote, or rejects with what went wrong. Its work goes to the page live:
 *  `@@code` pieces of the answer, `@@stage` (typecheck, repair N), every other line as a log line. */
function coder(name, phrase, extra = {}) {
  const env = { ...process.env, CODER_BACKEND: 'claude', CODER_CLAUDE_MODEL: MODELS[coderModel], CODER_DIR: 'src/features', CODER_STREAM: '1', ...extra };
  return new Promise((resolve, reject) => {
    const child = spawn('node', ['tools/coder.mjs', name, phrase], { cwd: ROOT, env });
    const timer = setTimeout(() => child.kill('SIGKILL'), 400_000);
    let buffer = '', log = '', reply = '', drafted = 0, lastDraft = 0;
    // a draft at most every 400 ms, and only when a statement more is whole
    const draftNow = (closed = false) => {
      const code = codeOf(reply);
      if (!code) return;
      const draft = draftOf(code.text, closed || code.closed);
      if (!draft || draft.statements <= drafted) return;
      drafted = draft.statements;
      lastDraft = Date.now();
      toApp({ t: 'draft', js: draft.js, statements: draft.statements });
      broadcast({ t: 'log', line: `draft: ${draft.statements} statements` });
    };
    const take = (chunk) => {
      buffer += chunk;
      let at;
      while ((at = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        if (line.startsWith('@@code ')) {
          const text = JSON.parse(line.slice(7));
          reply += text;
          broadcast({ t: 'code', text });
          if (Date.now() - lastDraft > 400) draftNow();
        } else if (line.startsWith('@@start ')) {
          if (reply) drafted = 0; // a repair writes the file again
          reply = '';
          broadcast({ t: 'stage', stage: 'writing', model: line.slice(8) });
        } else if (line.startsWith('@@stage typecheck')) {
          draftNow(true); // the whole file: its last statements too
          broadcast({ t: 'stage', stage: 'typecheck' });
        }
        else if (line.startsWith('@@stage ')) broadcast({ t: 'stage', stage: line.slice(8) });
        else if (line.startsWith('@@edits ')) broadcast({ t: 'stage', stage: 'writing' });
        else if (line.trim()) {
          log += `${line}\n`;
          broadcast({ t: 'log', line });
        }
      }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('close', (code) => {
      clearTimeout(timer);
      console.log(log.trim().split('\n').slice(-6).map((l) => `  ${l}`).join('\n'));
      const file = `${ROOT}src/features/${name}.ts`;
      if (code !== 0 || !/: clean/.test(log) || !existsSync(file)) return reject(new Error(log.trim().split('\n').slice(-3).join(' ').slice(0, 400) || `exit ${code}`));
      resolve(readFileSync(file, 'utf8'));
    });
  });
}

// The emulator steals the Mac's keyboard (it moves the camera), so the phrase is typed here, in a browser:
// http://localhost:8797 → POST /ask → the app gets it as ask.txt and sends it through its own chat (DevDrop.pollAsk).
const ADB = `${process.env.HOME}/SpaceProgram/android-sdk/platform-tools/adb`;
const DEVICE = process.env.PUNTO_DEVICE ?? 'emulator-5554';
const PAGE_FILE = fileURLToPath(new URL('./remote.html', import.meta.url));

function ask({ phrase, kind }) {
  if (typeof phrase !== 'string' || !phrase.trim()) throw new Error('пустая фраза');
  const file = `/tmp/punto-ask-${process.pid}.txt`;
  writeFileSync(file, `${kind === 'change' ? '!change ' : ''}${phrase.trim()}\n`);
  return new Promise((resolve, reject) =>
    execFile(ADB, ['-s', DEVICE, 'push', file, '/sdcard/Android/data/top.profy.punto/files/ask.txt'], (error, _out, err) =>
      error ? reject(new Error(String(err || error.message).trim().slice(0, 200))) : resolve({ ok: true })),
  );
}

const routes = {
  async make({ phrase }) {
    if (typeof phrase !== 'string' || !phrase.trim()) throw new Error('phrase: empty');
    const name = nextName();
    return { name, js: compileGame(await coder(name, phrase.trim())) };
  },
  async change({ name, phrase }) {
    const base = `${ROOT}src/features/${name}.ts`;
    if (!existsSync(base)) throw new Error(`no game ${name}`);
    const next = nextName();
    return { name: next, js: compileGame(await coder(next, phrase, { CODER_BASE: base, CODER_CHANGE: phrase })) };
  },
  async repair({ name, error }) {
    const base = `${ROOT}src/features/${name}.ts`;
    if (!existsSync(base)) throw new Error(`no game ${name}`);
    const next = nextName();
    return { name: next, js: compileGame(await coder(next, 'repair', { CODER_BASE: base, CODER_ERROR: String(error).slice(0, 4000) })) };
  },
};

createServer(async (req, res) => {
  const route = routes[req.url?.replace(/^\//, '') ?? ''];
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(readFileSync(PAGE_FILE));
  }
  if (req.url === '/model') {
    if (req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const { model } = JSON.parse(raw || '{}');
      if (!(model in MODELS)) return send(400, { error: `model: ${Object.keys(MODELS).join(' | ')}` });
      coderModel = model;
      console.log(`  coder model → ${model}`);
      broadcast({ t: 'model', model });
    }
    return send(200, { model: coderModel, models: Object.keys(MODELS) });
  }
  if (req.method === 'GET' && req.url === '/app-events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write(': hello app\n\n');
    apps.add(res);
    console.log(`  app connected (${apps.size})`);
    req.on('close', () => apps.delete(res));
    return;
  }
  if (req.method === 'GET' && req.url === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write(': hello\n\n');
    listeners.add(res);
    req.on('close', () => listeners.delete(res));
    return;
  }
  // the app says how its last game went when it ran it (CoderClient.report)
  if (req.method === 'POST' && req.url === '/ran') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const { name, error } = JSON.parse(raw || '{}');
    console.log(`  ${error ? '✗ in the app' : '✓ running in the app'}: ${name}${error ? ` — ${String(error).slice(0, 200)}` : ''}`);
    broadcast({ t: 'ran', name, error: error || null });
    return send(200, { ok: true });
  }
  if (req.method === 'POST' && req.url === '/ask') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try {
      console.log(`${new Date().toISOString().slice(11, 19)} /ask ${raw.slice(0, 200)}`);
      return send(200, await ask(JSON.parse(raw || '{}')));
    } catch (error) {
      return send(500, { error: error.message });
    }
  }
  if (req.method !== 'POST' || !route) return send(404, { error: 'not found' });
  if (busy) return send(409, { error: 'Punto is already making something' });
  let raw = '';
  for await (const chunk of req) raw += chunk;
  busy = true;
  const started = Date.now();
  try {
    const body = JSON.parse(raw || '{}');
    console.log(`${new Date().toISOString().slice(11, 19)} ${req.url} [${coderModel}] ${JSON.stringify(body).slice(0, 160)}`);
    broadcast({ t: 'begin', route: req.url.slice(1), phrase: body.phrase ?? `починка ${body.name}`, model: coderModel });
    const out = await route(body);
    broadcast({ t: 'done', name: out.name, ms: Date.now() - started });
    send(200, { ...out, ms: Date.now() - started });
    console.log(`  → ${out.name} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } catch (error) {
    console.log(`  ✗ ${error.message}`);
    broadcast({ t: 'fail', error: error.message });
    toApp({ t: 'end' });
    send(500, { error: error.message, ms: Date.now() - started });
  } finally {
    busy = false;
  }
}).listen(PORT, () => console.log(`Punto coder server on :${PORT} (claude -p, subscription)`));

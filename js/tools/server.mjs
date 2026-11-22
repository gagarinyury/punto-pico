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
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { compileGame } from './compile.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1] : 8797);
let busy = false;
// game names stay unique across restarts of this server: the coder's files in src/features are kept
const nextName = () => `made_${Date.now().toString(36)}`;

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

// The emulator steals the Mac's keyboard (it moves the camera), so the phrase is typed here, in a browser:
// http://localhost:8797 → POST /ask → the app gets it as ask.txt and sends it through its own chat (DevDrop.pollAsk).
const ADB = `${process.env.HOME}/SpaceProgram/android-sdk/platform-tools/adb`;
const DEVICE = process.env.PUNTO_DEVICE ?? 'emulator-5554';
const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Punto — пульт</title>
<style>body{font:18px system-ui;background:#16181e;color:#eee;max-width:640px;margin:40px auto;padding:0 16px}
input{width:100%;font:20px system-ui;padding:14px;border-radius:12px;border:0;background:#262a33;color:#fff;box-sizing:border-box}
button{font:18px system-ui;padding:12px 22px;border-radius:24px;border:0;margin:12px 8px 0 0;cursor:pointer}
#log{color:#9aa0ad;margin-top:20px;white-space:pre-wrap}</style>
<h2>Punto · задание в эмулятор</h2>
<input id=t autofocus placeholder="Например: аквариум с рыбками вокруг меня">
<div><button onclick="go('make')">Сделать</button><button onclick="go('change')">Изменить</button></div>
<div id=log></div>
<script>
const log=(m)=>document.getElementById('log').textContent=m+'\\n'+document.getElementById('log').textContent;
async function go(kind){const t=document.getElementById('t');const p=t.value.trim();if(!p)return;
const r=await fetch('/ask',{method:'POST',body:JSON.stringify({phrase:p,kind})}).then(r=>r.json());
log((r.error?'✗ ':'→ ')+p+(r.error?' — '+r.error:''));t.value='';}
document.getElementById('t').addEventListener('keydown',e=>{if(e.key==='Enter')go('make')});
</script>`;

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
    return res.end(PAGE);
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

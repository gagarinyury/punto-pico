// How well do models know the PICO Spatial SDK (Kotlin, ECS)? Same method as merci-2.0/sidecar/probe/api-quiz.mjs
// (Godot): the model lists a class's public members from memory (no reference), the answer is checked against PICO's
// own API reference (~/SpaceProgram/pico-home/6.2/agent-vault/spatial/api-reference/*.md, SDK 6.2).
// knows = the model did not say "unknown"; precision = named members that exist; recall = real members it named.
//   node pico-quiz.mjs [--models haiku,sonnet] [--lanes 8]
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REF = `${process.env.HOME}/SpaceProgram/pico-home/6.2/agent-vault/spatial/api-reference`;
const MODELS = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5' };
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const models = arg('--models', 'haiku,sonnet').split(',');
const lanes = Number(arg('--lanes', '8'));
const forced = process.argv.includes('--forced'); // no "unknown" way out: how good is the guess

// classes our host uses or would use: scene objects, meshes/materials, physics, panels, anchors, room planes, hands, math
const PICK = ['Entity', 'ModelEntity', 'ModelComponent', 'TransformComponent', 'CollisionComponent', 'RigidBodyComponent',
  'InteractableComponent', 'AttachmentPanelComponent', 'AnchorEntity', 'MeshResource', 'PhysicallyBasedMaterial',
  'PlaneTrackingManager', 'PlaneAnchor', 'DataProvider', 'HandTrackingData', 'Vector3', 'Quat', 'Transform'];

// class → {pkg, members} from the reference: `fun|val|var name` lines inside the class's section
const classes = new Map();
for (const f of readdirSync(REF).filter((x) => x.endsWith('.md'))) {
  const pkg = f.slice(0, -3);
  const parts = readFileSync(`${REF}/${f}`, 'utf8').split(/^# (?=[A-Z]\w*\s*$)/m);
  for (const p of parts.slice(1)) {
    const name = p.split('\n')[0].trim();
    const members = new Set([...p.matchAll(/^\s+(?:@[^\n]*?\s)?(?:(?:override|open|abstract|final|operator|infix|suspend|inline|const|lateinit)\s+)*(?:fun|val|var)\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?([a-zA-Z_]\w*)/gm)].map((m) => m[1]));
    if (!classes.has(name) || members.size > classes.get(name).members.size) classes.set(name, { pkg, members });
  }
}

function ask(model, q) {
  const dir = mkdtempSync(join(tmpdir(), 'pico-quiz-'));
  writeFileSync(`${dir}/s.md`, 'You answer from memory only. Output JSON only, no prose.');
  return new Promise((resolve) => {
    const c = spawn('claude', ['-p', '--model', MODELS[model], '--effort', 'low', '--system-prompt-file', `${dir}/s.md`, '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--no-chrome', '--output-format', 'json'], { cwd: dir });
    let out = '';
    c.stdout.on('data', (d) => (out += d));
    c.on('close', () => { rmSync(dir, { recursive: true, force: true }); try { resolve(JSON.parse(out).result ?? ''); } catch { resolve(''); } });
    c.stdin.end(q);
  });
}

const jobs = [];
for (const m of models) for (const name of PICK) {
  const c = classes.get(name);
  if (!c) { console.log(`not in reference: ${name}`); continue; }
  jobs.push({ m, name, c });
}
const results = [];
let next = 0;
await Promise.all(Array.from({ length: lanes }, async () => {
  while (next < jobs.length) {
    const { m, name, c } = jobs[next++];
    const q = forced
      ? `PICO Spatial SDK for Android (Kotlin, ECS), package ${c.pkg}, class ${name}. List its public methods and properties as best you can, names only. Format: {"methods": [...], "properties": [...]}`
      : `PICO Spatial SDK for Android (Kotlin, ECS), package ${c.pkg}, class ${name}. List its public methods and properties (names only, including ones inherited only if you are sure they are declared on this class). If you do not know this class, answer {"unknown": true}. Format: {"methods": [...], "properties": [...]}`;
    const raw = await ask(m, q);
    let j = {};
    try { j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch {}
    const named = [...new Set([...(j.methods ?? []), ...(j.properties ?? [])].map((x) => String(x).replace(/\(.*$/, '').trim()))];
    const hit = named.filter((n) => c.members.has(n));
    const r = { model: m, cls: name, pkg: c.pkg, unknown: !!j.unknown || !named.length, real: c.members.size, named: named.length, hits: hit.length,
      precision: named.length ? hit.length / named.length : null, recall: c.members.size ? hit.length / c.members.size : null,
      invented: named.filter((n) => !c.members.has(n)).slice(0, 12) };
    results.push(r);
    console.log(`${m.padEnd(6)} ${name.padEnd(26)} ${r.unknown ? 'unknown' : `P ${(r.precision * 100).toFixed(0)}% R ${(r.recall * 100).toFixed(0)}% (${hit.length}/${c.members.size}, named ${named.length})`}`);
  }
}));
writeFileSync(new URL(`./pico-quiz-${forced ? 'forced-' : ''}${new Date().toISOString().slice(0, 10)}.json`, import.meta.url), JSON.stringify(results, null, 1));
for (const m of models) {
  const rs = results.filter((r) => r.model === m && !r.unknown);
  const sum = (k) => rs.reduce((a, r) => a + r[k], 0);
  const all = results.filter((r) => r.model === m);
  console.log(`${m}: knows ${rs.length}/${all.length} classes; precision ${(100 * sum('hits') / Math.max(1, sum('named'))).toFixed(0)}% (${sum('hits')}/${sum('named')}); recall ${(100 * sum('hits') / Math.max(1, sum('real'))).toFixed(0)}% (${sum('hits')}/${sum('real')})`);
}

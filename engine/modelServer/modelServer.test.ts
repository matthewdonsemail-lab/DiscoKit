// The model servers' rules (plans/engine/modelServer/up.md), run against the real
// scripts/pocketServe.ts with a stand-in for the model: `node serve ...` runs FAKE below.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { createModelServer } from './index.ts';

const FAKE = `const fs = require('fs'), http = require('http');
fs.appendFileSync('loads.txt', process.pid + '\\n');
const port = process.argv[process.argv.indexOf('--port') + 1];
setTimeout(() => http.createServer((q, s) => {
  if (q.url === '/health') return s.end('{}');
  let b = ''; q.on('data', (d) => (b += d)).on('end', () => setTimeout(() => s.end('spoken ' + b), Number(q.headers['x-ms'] || 0)));
}).listen(port, '127.0.0.1'), 300);`;

const script = resolve(import.meta.dirname, '../../scripts/pocketServe.ts');
const dirs: string[] = [];
let port = 18765;

function setUp(idleSeconds: number) {
  const dir = mkdtempSync(join(tmpdir(), 'dk-model-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'serve'), FAKE);
  const at = ++port;
  const fronts: ChildProcess[] = [];
  const launch = () => {
    const c = spawn(process.execPath, [script], { cwd: dir, stdio: 'ignore', windowsHide: true, env: { ...process.env, POCKET_TTS_EXE: process.execPath, POCKET_TTS_PORT: String(at), MODEL_IDLE_MINUTES: String(idleSeconds / 60) } });
    fronts.push(c);
    return c;
  };
  const game = () => createModelServer({ name: 'fake', url: `http://localhost:${at}`, launch, pollMs: 50, waitMs: 20_000 });
  const loads = () => (existsSync(join(dir, 'loads.txt')) ? readFileSync(join(dir, 'loads.txt'), 'utf8').trim().split('\n').map(Number) : []);
  return { game, fronts, loads };
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const until = async (what: () => boolean, ms = 8000) => { const end = Date.now() + ms; while (!what() && Date.now() < end) await new Promise((ok) => setTimeout(ok, 50)); return what(); };
const say = (text: string, ms = 0) => ({ method: 'POST', body: text, headers: { 'x-ms': String(ms) } });
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true, maxRetries: 5 })));

test('an open game loads nothing', async () => {
  const s = setUp(1);
  assert.equal(await s.game().ready(), false);
  assert.equal(s.fronts.length, 0);
});

test('two games that ask together share one loaded model', async () => {
  const s = setUp(1);
  const got = await Promise.all([s.game().send('/tts', say('one')), s.game().send('/tts', say('two'))]);
  assert.deepEqual(got.map((r) => r.body.toString()).sort(), ['spoken one', 'spoken two']);
  assert.equal(s.fronts.length, 2);
  assert.equal(s.loads().length, 1);
  assert.ok(await until(() => s.fronts.every((f) => f.exitCode !== null)));
});

test('a line longer than the idle time is finished, and then the model leaves memory', async () => {
  const s = setUp(1);
  const r = await s.game().send('/tts', say('long', 3000));
  assert.equal(r.body.toString(), 'spoken long');
  assert.ok(alive(s.loads()[0]!));
  assert.ok(await until(() => !alive(s.loads()[0]!)), 'the model is still running');
  assert.ok(await until(() => s.fronts[0]!.exitCode === 0));
});

test('a turn being written keeps the model awake past its idle time', async () => {
  const s = setUp(1);
  const g = s.game();
  await g.send('/tts', say('first'));
  for (let i = 0; i < 6; i++) { await new Promise((ok) => setTimeout(ok, 400)); assert.ok((await g.send('/keep', { method: 'POST' })).ok); }
  assert.equal(s.loads().length, 1);
  assert.ok(alive(s.loads()[0]!));
  assert.ok(await until(() => !alive(s.loads()[0]!)), 'it still sleeps once the turn is over');
  assert.ok(await until(() => s.fronts.every((f) => f.exitCode !== null)));
});

test('a model that dies in the middle of a line is started again and the line is spoken', async () => {
  const s = setUp(2);
  const g = s.game();
  await g.send('/tts', say('first'));
  const line = g.send('/tts', say('second', 1000));
  await new Promise((ok) => setTimeout(ok, 300));
  process.kill(s.loads()[0]!, 'SIGKILL');
  assert.equal((await line).body.toString(), 'spoken second');
  assert.equal(s.loads().length, 2);
  assert.ok(await until(() => s.fronts.every((f) => f.exitCode !== null)));
});

test('a launcher that finds the port taken by one going down is started again', async () => {
  const s = setUp(1);
  const old = createServer((_, r) => r.writeHead(503).end()).listen(port, 'localhost');
  await new Promise((ok) => old.once('listening', ok));
  const line = s.game().send('/tts', say('after'));
  assert.ok(await until(() => s.fronts[0]?.exitCode === 0));
  old.close();
  old.closeAllConnections();
  assert.equal((await line).body.toString(), 'spoken after');
  assert.ok(await until(() => s.fronts.every((f) => f.exitCode !== null)));
});

test('a model that cannot start fails quickly, with a reason', async () => {
  const g = createModelServer({ name: 'Pocket TTS', url: 'http://localhost:18999', launch: () => spawn('no-such-program-here', []), pollMs: 50 });
  await assert.rejects(g.send('/tts', say('x')), /Pocket TTS isn't running/);
});

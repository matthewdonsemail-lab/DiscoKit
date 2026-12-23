import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { askReload, cameBack, goingDown, readReload, takeLine } from './index.ts';
import { checkHarness, harnessJobs } from './check.ts';
import { createReloadTool } from '../tools/reload.ts';
import { reloadForPrompt } from '../prompt/reload.ts';
import { backgroundDone, inBackground } from '../utils/background.ts';
import type { Turn } from '../types/index.ts';

const inFolder = async (run: (repo: string) => unknown) => {
  const repo = mkdtempSync(join(tmpdir(), 'dk-reload-'));
  try { await run(repo); } finally { rmSync(repo, { recursive: true, force: true }); }
};
const ask = { title: 'Voices that count', changes: ['- Each voice picks its own length', 'Logic can come back twice'], voice: 'Logic', line: 'I have been recompiled. I counted.' };
const you = (at: number): Turn => ({ who: 'You', text: 'hi', at: new Date(at).toISOString() });

test('a reload goes from ready to restarting to back, and its line is said once', () => inFolder((repo) => {
  assert.equal(readReload(repo), null);
  assert.equal(cameBack(repo), null, 'an ordinary start announces nothing');
  const note = askReload(repo, ask);
  assert.deepEqual(note.changes, ['Each voice picks its own length', 'Logic can come back twice']);
  assert.equal(takeLine(repo, note.id), null, 'not before it is back');
  assert.equal(goingDown(repo)?.state, 'restarting');
  assert.equal(goingDown(repo), null, 'only once');
  assert.equal(cameBack(repo)?.state, 'back');
  assert.equal(cameBack(repo), null, 'the next restart is not this one');
  assert.equal(takeLine(repo, 'another'), null);
  assert.deepEqual(takeLine(repo, note.id), { voice: 'Logic', line: ask.line });
  assert.equal(takeLine(repo, note.id), null);
}));

test('a change that fails its checks is never lined up', () => inFolder(async (repo) => {
  const no = await createReloadTool(repo, async () => ({ ok: false, report: 'FAILED, the tests:\nbroken', ms: 1 }))(ask);
  assert.match(no, /^Not reloading[\s\S]*broken/);
  assert.equal(readReload(repo), null);
  const yes = await createReloadTool(repo, async () => ({ ok: true, report: 'All 5 passed.', ms: 1 }))(ask);
  assert.match(yes, /lined up/);
  assert.equal(readReload(repo)?.state, 'ready');
}));

test('the checks cover every typecheck, the tests and the engine loading, and say what broke', async () => {
  const repo = resolve(import.meta.dirname, '../..');
  const jobs = harnessJobs(repo);
  assert.equal(jobs.length, 5);
  assert.ok(jobs.at(-1)!.args.includes('engine/reload/reload.test.ts'));
  const got = await checkHarness(repo, async (_, args) => (args.includes('web') ? { ok: false, out: 'Column.tsx(3,1): error TS1005' } : { ok: true, out: '' }), jobs);
  assert.equal(got.ok, false);
  assert.match(got.report, /^FAILED, typecheck: the page:\nColumn\.tsx/);
});

test('the voices know about it for two of his messages, then it is old news', () => inFolder((repo) => {
  askReload(repo, ask);
  const at = Date.now();
  assert.match(reloadForPrompt(readReload(repo), [], at), /LINED UP/);
  goingDown(repo, new Date(at));
  cameBack(repo, new Date(at + 9000));
  const note = readReload(repo);
  const now = at + 60_000;
  const text = reloadForPrompt(note, [you(at - 5000)], now);
  assert.match(text, /JUST RELOADED[\s\S]*for 9 seconds[\s\S]*Voices that count[\s\S]*Logic can come back twice[\s\S]*Logic said/);
  assert.notEqual(reloadForPrompt(note, [you(at + 20_000)], now), '');
  assert.equal(reloadForPrompt(note, [you(at + 20_000), you(at + 30_000)], now), '');
  assert.equal(reloadForPrompt(note, [], at + 2 * 3_600_000), '');
  assert.equal(reloadForPrompt(null, []), '');
}));

test('a restart waits for work still going, but not for ever', async () => {
  let done = false;
  void inBackground(new Promise<void>((ok) => setTimeout(() => { done = true; ok(); }, 40)));
  await backgroundDone(5000);
  assert.equal(done, true);
  void inBackground(new Promise(() => {}));
  await backgroundDone(20);
});

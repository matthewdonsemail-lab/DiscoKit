import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heardSteps, stepClock, uncovered } from './clock.ts';
import { fullScenes } from '../../prompt/ledger.ts';
import { buildPrefix, speakersLines } from '../../prompt/prefix.ts';
import { onlyReads } from '../../tools/index.ts';
import type { Cast } from '../../types/index.ts';

test('each step knows when it began, and a wait nobody timed is found', () => {
  let t = 1000;
  const steps = stepClock(1000, () => t);
  t = 3000;
  steps.push({ label: 'a', ms: 2000 });
  t = 9000;
  steps.push({ label: 'b', ms: 4000 }, { label: 'inside b', ms: 1000 });
  assert.deepEqual(steps.map((s) => s.at), [0, 4000, 7000]);
  assert.equal(uncovered(steps, 10_000), 4000);
  assert.equal(JSON.parse(JSON.stringify(steps)).length, 3);
});

test('what the page sends is checked', () => {
  assert.deepEqual(heardSteps('x'), []);
  assert.deepEqual(heardSteps([{ label: 'ok', ms: 5.4 }, { label: 1, ms: 2 }, { label: 'no', ms: -1 }, null]), [{ label: 'ok', ms: 5, page: true }]);
});

const cast = new Map(['logic', 'drama'].map((id) => [id, { skill: { id, name: id, tagline: 't' }, lines: [{ conversation: 'c', text: `${id} speaks` }] }])) as unknown as Cast;
test('the fixed prompt leaves the lines out, and only those speaking bring theirs', () => {
  assert.doesNotMatch(buildPrefix(cast, [], [], {}, { toolsText: '' }).text, /drama speaks/);
  assert.match(buildPrefix(cast, [], [], {}, { toolsText: '', whole: true }).text, /drama speaks/);
  const mine = speakersLines(cast, ['logic']);
  assert.match(mine, /logic speaks/);
  assert.doesNotMatch(mine, /drama speaks/);
  assert.equal(speakersLines(cast, []), '');
});

test('searches may run side by side, anything that changes something may not', () => {
  assert.ok(onlyReads('bash', { command: 'log search "rent" --limit 8 --json | head -c 3000' }));
  assert.ok(onlyReads('web_search', { query: 'x' }));
  for (const command of ['echo hi > notes.md', 'node fix.js', 'git push']) assert.ok(!onlyReads('bash', { command }));
  assert.ok(!onlyReads('write', {}) && !onlyReads('mcp_call', {}) && !onlyReads('treg_call', {}));
});

test('scenes keep to their budget: the closest first, what it leads to only if there is room', async () => {
  const text: Record<number, string> = { 1: `${'a'.repeat(400)}\nconversation 9 [x]`, 2: 'b'.repeat(400), 9: 'z'.repeat(400) };
  const s = (conv: number) => ({ conv, title: '', situation: '', lines: [] });
  const get = (c: number) => text[c] ?? null;
  const tight = await fullScenes([s(1), s(2)], get, 900);
  assert.ok(tight[0]!.startsWith('aaa') && !tight[0]!.includes('zzz'));
  assert.ok(tight[1]!.startsWith('bbb'));
  assert.ok((await fullScenes([s(1), s(2)], get))[0]!.includes('zzz'));
  assert.ok((await fullScenes([s(1)], get, 100))[0]!.length <= 100);
});

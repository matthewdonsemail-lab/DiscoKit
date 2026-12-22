import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { FAILED, SITUATIONS } from '../constants/situations.ts';
import { closest, situationForWriter, situationIn, situationLines, situationScenes, situationsForPlan } from './situations.ts';
import { loadBits } from '../cast/bits.ts';
import { conversationText } from '../cast/conversation.ts';

const DB = 'data/disco-api/disco.db';
const by = (id: string) => SITUATIONS.find((s) => s.id === id)!;

test('every situation has its own id and name, and all of them reach the plan', () => {
  assert.equal(new Set(SITUATIONS.map((s) => s.id)).size, SITUATIONS.length);
  assert.equal(new Set(SITUATIONS.map((s) => s.name)).size, SITUATIONS.length);
  const plan = situationsForPlan([by('broke')], {});
  for (const s of SITUATIONS) assert.ok(plan.includes(s.name), s.name);
});

test('the closest is the one whose line scored best', () => {
  const scores = situationLines.map((l) => (l.id === 'broke' ? 0.9 : l.id === 'food' ? 0.8 : 0.1));
  assert.deepEqual(closest(scores, 2).map((s) => s.id), ['broke', 'food']);
});

test('the plan has the last word', () => {
  const near = [by('machine')];
  assert.equal(situationIn("THE SITUATION: THE DOOR THAT WON’T OPEN. The bank is the door.\nTHE TONE: play", near)?.id, 'locked');
  assert.equal(situationIn('## THE SITUATION\n\nMISSING SOMEONE\nShe is the memory.\n\n## THE TONE\n\nquiet', near)?.id, 'missing');
  assert.equal(situationIn('THE SITUATION: none\nTHE TONE: play', near), null);
  assert.equal(situationIn(null, near)?.id, 'machine');
  assert.equal(situationForWriter(null, {}), '');
});

test('every line it points at is in the game, and its scenes come whole', { skip: !existsSync(DB) }, async () => {
  const bits = loadBits(DB);
  for (const s of [...SITUATIONS, FAILED]) s.from.forEach(([conv, ids], i) => assert.equal(bits[s.id]![i]!.split('\n').length, ids.length, `${s.id} ${conv}`));
  const scenes = await situationScenes(by('the-voices'), bits, ['Drama', 'Volition'], (c) => conversationText(DB, c));
  assert.equal(scenes.length, 1);
  assert.match(scenes[0]!.title, /KLAASJE/);
  assert.deepEqual(new Set(scenes[0]!.lines.map((l) => l.role)), new Set(['skill', 'you']));
});

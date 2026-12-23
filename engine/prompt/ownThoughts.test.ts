// The thoughts made his: what goes along, and what's let through. Everything here is made up.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copies, saidFor, shaped, shapingMessages, type Said, type Shaping } from './ownThoughts.ts';
import { canBeHis } from '../game/ownThoughts.ts';
import type { Thought } from '../types/index.ts';

const t = { id: 'kettle', name: 'Kettle Baron', problem: 'You own nine kettles and not one of them has ever loved you back, sir.', solution: 'It was the tea all along that held the empire together, wasn’t it?', effects: [] } as unknown as Thought;
const say = (id: number, text: string, threadId = 1): Said => ({ id, threadId, at: '2026-01-01T00:00:00Z', text });
const job = (want: Shaping['want'], own: Shaping['own'] = null): Shaping => ({ t, own, want, elsewhere: [] });
const said = [say(1, "I've painted the shed door blue four times"), say(2, 'The neighbour calls it a phase', 2)];
const GOOD = 'Four coats of blue on one shed door, and the neighbour has the nerve to call it a phase. A phase of what? Doors have fallen for less.';
const reply = (r: object) => ({ thoughts: [{ id: 'kettle', idea: 'the shed', from: ["i've painted the shed door BLUE", 'I own a yacht'], ...r }] });

test('it keeps what fits, with only the quotes he really said', () => {
  const own = shaped(reply({ problem: GOOD }), [job(['problem'])], said, 2).get('kettle')!;
  assert.equal(own.problem, GOOD);
  assert.deepEqual(own.from, ["i've painted the shed door BLUE"]);
  assert.equal(own.upTo, 2);
});

test("the game's own sentences never pass for his", () => {
  assert.ok(copies('Well now: you own nine kettles, and not one of the sheds.', t));
  assert.ok(!copies(GOOD, t));
  assert.equal(shaped(reply({ problem: `${GOOD} You own nine kettles and not one of them.` }), [job(['problem'])], said, 2).size, 0);
});

test('a part that fails is left as it was, and the other is kept', () => {
  const before = { idea: 'old', problem: GOOD, solution: '', from: [], upTo: 1 };
  const own = shaped(reply({ solution: 'Too short.' }), [job(['solution'], before)], said, 2);
  assert.equal(own.size, 0);
  const both = shaped(reply({ problem: GOOD, solution: 'Too short.' }), [job(['problem', 'solution'])], said, 2).get('kettle')!;
  assert.deepEqual([both.problem, both.solution], [GOOD, '']);
});

test('a broken reply gives nothing', () => {
  for (const bad of [null, {}, { thoughts: 'x' }, { thoughts: [null, 3, { id: 'other' }] }]) assert.equal(shaped(bad, [job(['problem'])], said, 2).size, 0);
});

test('every thread goes along; past the room, the newest and the closest to the thought do', () => {
  assert.equal(saidFor(said, [job(['problem'])]).length, 2);
  const old = say(1, 'my kettles and the tea empire', 1);
  const filler = Array.from({ length: 200 }, (_, i) => say(i + 2, `nothing much happening at all number ${i}`, 2));
  const kept = saidFor([old, ...filler], [job(['problem'])], 2000);
  assert.ok(kept.includes(old) && kept.includes(filler.at(-1)!) && !kept.includes(filler[0]!));
  assert.ok(kept.reduce((n, s) => n + s.text.length + 24, 0) <= 2000);
  const sent = shapingMessages([job(['problem'])], said, [])[1]!.content;
  assert.match(sent!, /\[thread 1, 2026-01-01\][\s\S]*\[thread 2, 2026-01-01\]/);
});

test('the one about ending it all is never written about him', () => {
  assert.ok(canBeHis(t));
  assert.ok(!canBeHis({ ...t, id: 'suicide_is_painless' }));
});

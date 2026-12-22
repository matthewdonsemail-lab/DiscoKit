import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callback, marksForPrompt, marksOf, oddsFrom, withOdds } from './marks.ts';
import { toOptions } from './turn/options.ts';
import { withRetries } from './outcomes.ts';
import { rollCheck } from './checks.ts';
import type { Skill, Turn } from '../types/index.ts';

const turns: Turn[] = Array.from({ length: 8 }, (_, i) => [{ who: 'You', text: `the thing I said number ${i + 1}` }, { who: 'Logic', text: 'Noted.' }]).flat() as Turn[];
const marks = marksOf(turns);

test('only what he did moves the odds, one point each and three at most', () => {
  const odd = (turn: number, helps = true) => ({ turn, why: 'Said it out loud', helps });
  assert.deepEqual(oddsFrom([odd(2), odd(2), odd(99), { turn: 3, why: '' }], marks), [{ turn: 2, why: 'Said it out loud', shift: -1 }]);
  assert.equal(oddsFrom([odd(1), odd(2), odd(3), odd(4)], marks).length, 3);
  assert.equal(oddsFrom([odd(1, false)], marks)[0]!.shift, 1);
  assert.deepEqual(oddsFrom('nonsense', marks), []);
  assert.deepEqual(oddsFrom(undefined, marks), []);
});

test('the target moves with them, and the difficulty is named for it', () => {
  const o = oddsFrom([{ turn: 1, why: 'a' }, { turn: 2, why: 'b' }], marks);
  assert.deepEqual(withOdds(['Medium', 10], o), ['Easy', 8]);
  assert.deepEqual(withOdds(['Trivial', 6], o), ['Trivial', 6]);
  assert.deepEqual(withOdds(['Medium', 10], []), ['Medium', 10]);
});

test('they stay with the option, the roll and the second try', () => {
  const skills = [{ id: 'logic', name: 'Logic', attribute: 'Intellect' }] as unknown as Skill[];
  const [o] = toOptions([{ text: 'Work it out', skill: 'Logic', difficulty: 'Medium', odds: [{ turn: 1, why: 'Knows the price', helps: true }] }], skills, () => 3, { marks });
  assert.equal(o!.target, 9);
  const check = { ...rollCheck(o as typeof o & { skill: string }, 3), success: false };
  assert.equal(check.target, 9);
  assert.deepEqual(withRetries([], [...turns, { who: 'You', text: 'Work it out', check }])[0]!.odds, o!.odds);
});

test('an option never sends him to bed, unless he raised it', () => {
  const raw = [{ text: 'Go to sleep.' }, { text: 'Tell them the truth.' }];
  assert.deepEqual(toOptions(raw, [], () => 3).map((o) => o.text), ['Tell them the truth.']);
  assert.equal(toOptions(raw, [], () => 3, { restful: true }).length, 2);
});

test('something from well before comes back every fourth turn', () => {
  assert.equal(callback(marks, 8), null);
  const back = callback(marks, 11);
  assert.ok(back && back.turn <= 6);
  assert.equal(callback([], 11), null);
  assert.match(marksForPrompt(marks), /8: the thing I said number 8/);
});

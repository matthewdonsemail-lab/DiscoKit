import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CHECK_KINDS, MENUS, REPLY_KINDS, SELVES } from '../constants/choices.ts';
import { asWritten, choicesForPlan, choicesForWriter, dealReplies, isErrand, moveIn, movesOf, reckoning, repliesForWriter, standing, standingOdds, withoutErrands } from './choices.ts';
import { sectionOf } from './cast.ts';
import { beliefsIn } from './politics.ts';
import { BELIEFS } from '../constants/beliefs.ts';
import { loadBits } from '../cast/bits.ts';
import { toOptions } from '../game/turn/options.ts';
import type { Skill, Turn } from '../types/index.ts';

const skills = [{ id: 'logic', name: 'Logic', attribute: 'Intellect' }, { id: 'drama', name: 'Drama', attribute: 'Intellect' }] as unknown as Skill[];
const plan = (self: string, backed = 'none', shut = 'none') => `## WHO HE'S BEING\n\n${self}\n\n## SIDED WITH\n\n${backed}\n\n## SHUT DOWN\n\n${shut}\n\n## THE TONE\n\nplay`;
const you = (text: string, p?: string): Turn => ({ who: 'You', text, plan: p });

test('a reply is read from the plan, with the name alone on its line or not', () => {
  assert.equal(moveIn(plan('THE SORRY ONE'), 'sorry', 1, skills).self?.id, 'sorry_cop');
  const m = moveIn("WHO HE'S BEING: THE SUPERSTAR, he says so\nSIDED WITH: Drama\nSHUT DOWN: Logic", 'x', 1, skills);
  assert.deepEqual([m.self?.id, m.backed, m.shut], ['superstar_cop', ['drama'], ['logic']]);
  assert.equal(moveIn(plan('none, not even THE SORRY ONE'), 'x', 1, skills).self, null);
  assert.equal(moveIn(null, 'x', 1, skills).self, null);
});

test('a name in capitals under a heading is not taken for the next heading', () => {
  assert.equal(sectionOf('## THE POLITICS\n\nHARD CORE\nproof\n\n## THE TONE\n\nplay', 'THE POLITICS'), 'HARD CORE\nproof');
  const b = BELIEFS.find((x) => x.name === 'HARD CORE')!;
  assert.equal(beliefsIn('THE POLITICS\nHARD CORE\nWHO SPEAKS: x', [b], [b.skill.id]).length, 1);
});

test('the same self four times comes to a head, quoting what he said', () => {
  const turns = ['sorry', 'my fault', 'forgive me', 'I am sorry again'].map((t) => you(t, plan('THE SORRY ONE')));
  assert.equal(reckoning(movesOf(turns.slice(0, 3), skills)), null);
  const moves = movesOf(turns, skills);
  assert.equal(reckoning(moves)?.self.id, 'sorry_cop');
  const text = choicesForWriter(moves, [{ text: 'No.' }], skills, ['logic']);
  assert.match(text, /THE RECKONING/);
  assert.match(text, /"my fault"/);
  assert.match(text, /and not "No\."/);
  assert.equal(reckoning([...moves, moveIn(plan('none'), 'x', 5, skills)]), null);
  assert.match(choicesForPlan('x', [], movesOf(turns.slice(0, 3), skills)), /IF he is THE SORRY ONE again/);
});

test('what he says when he is hurting never counts towards a self', () => {
  assert.equal(moveIn(plan('THE SORRY ONE').replace('play', 'quiet. He is broke'), 'sorry', 1, skills).self, null);
});

test('siding with a voice makes its checks easier, shutting it down harder', () => {
  const moves = movesOf([you('a', plan('none', 'Drama', 'Logic')), you('b', plan('none', 'Drama', 'Logic'))], skills);
  assert.equal(standing(moves).get('drama'), 2);
  const odds = standingOdds(moves);
  assert.equal(odds('drama')?.shift, -1);
  assert.equal(odds('logic')?.shift, 1);
  assert.equal(odds('volition'), null);
  const [o] = toOptions([{ text: 'Work it out', skill: 'Logic', difficulty: 'Medium' }], skills, () => 3, { standing: odds });
  assert.equal(o!.target, 11);
  assert.match(choicesForWriter(moves, [], skills, ['logic', 'drama']), /Logic: he keeps shutting it down/);
});

test('errands are spotted, and talk is not', () => {
  for (const t of ['Go on then, pull the kite back while the wind is up.', 'Write the recipe out as a list.', "Read the parrot's diary and tell me.", 'Bulk download all the hats.', '"Send it now."', 'Find one of the plums, trace it to its tree.']) assert.ok(isErrand(t), t);
  for (const t of ['"Who asked you?"', "I'm not nervous, I'm a superstar.", '(Say nothing.)', 'Finishing things is for people with time.', '"Drama, you wrote that."', 'What is it hiding?', '"Right. Everybody out."', 'Tell the room you have never felt better.']) assert.ok(!isErrand(t), t);
});

test('errands leave the page, but it is never left with fewer than three', () => {
  const o = (text: string) => ({ text });
  assert.deepEqual(withoutErrands([o('Send it'), o('a'), o('b'), o('c'), o('Fix it')], 0).map((x) => x.text), ['a', 'b', 'c']);
  assert.equal(withoutErrands([o('Send it'), o('a'), o('b'), o('c')], 1).length, 4);
  assert.equal(withoutErrands([o('Send it'), o('Fix it'), o('a')], 0).length, 3);
});

test('said in quotes, a gesture in brackets, a thought bare', () => {
  assert.equal(asWritten('Who asked you?', 'say'), '"Who asked you?"');
  assert.equal(asWritten('"Who asked you?"', 'say'), '"Who asked you?"');
  assert.equal(asWritten('Say nothing.', 'act'), '(Say nothing.)');
  assert.equal(asWritten('I am fine.', 'think'), 'I am fine.');
  assert.equal(asWritten('(Nod.) "Yes."', undefined), '(Nod.) "Yes."');
});

test('the replies vary from turn to turn, and always hold a thought', () => {
  const dealt = Array.from({ length: 12 }, (_, t) => dealReplies(1, t));
  for (const d of dealt) {
    assert.equal(new Set(d.map((k) => k.id)).size, 4);
    assert.ok(d.some((k) => k.as === 'think'));
  }
  assert.equal(new Set(dealt.flat().map((k) => k.id)).size, REPLY_KINDS.length);
  assert.ok(CHECK_KINDS.length > 3);
  const at = (tipped: boolean) => repliesForWriter({ seed: 1, turnNo: 3, quiet: false, asked: false, tipped, bits: {} });
  assert.match(at(true), /THE ACT/);
  assert.doesNotMatch(at(false), /THE ACT/);
});

test("every self is a thought he can hold, and every menu is in the game", { skip: !existsSync('data/disco-api/disco.db') }, async () => {
  const { readFileSync } = await import('node:fs');
  const ids = new Set((JSON.parse(readFileSync('discoelysiumgame/data/thoughts.json', 'utf8')) as { id: string }[]).map((t) => t.id));
  for (const s of SELVES) assert.ok(ids.has(s.id), s.id);
  const menus = loadBits('data/disco-api/disco.db')[MENUS.id]!;
  MENUS.from.forEach(([conv, lines], i) => {
    const got = menus[i]!.split('\n');
    assert.equal(got.length, lines.length, String(conv));
    assert.ok(!got[0]!.startsWith('YOU:') && got.slice(1).every((l) => l.startsWith('YOU:')), String(conv));
  });
});

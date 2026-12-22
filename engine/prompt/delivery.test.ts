import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { SHAPES_PLAY, SHAPES_QUIET, SHAPES_ONE, dealShape } from '../constants/shapes.ts';
import { delivery, habits, toneOf } from './delivery.ts';
import { parseCast, sectionOf } from './cast.ts';
import { ledgerActive, LEDGER_BEATS, type LedgerEntry } from './ledger.ts';
import { recentHistory } from './history.ts';
import { loadBits } from '../cast/bits.ts';
import type { SkillRank, Turn } from '../types/index.ts';

const people = [{ id: 'logic', name: 'Logic' }, { id: 'half-light', name: 'Half Light' }, { id: 'drama', name: 'Drama' }] as unknown as SkillRank[];

test('every shape comes up once before any comes back, and never twice running', () => {
  for (const deck of [SHAPES_PLAY, SHAPES_QUIET]) for (let seed = 0; seed < 200; seed++) {
    const dealt = Array.from({ length: deck.length * 6 }, (_, n) => dealShape(deck, seed, n).id);
    for (let r = 0; r < 6; r++) assert.equal(new Set(dealt.slice(r * deck.length, (r + 1) * deck.length)).size, deck.length);
    for (let i = 1; i < dealt.length; i++) assert.notEqual(dealt[i], dealt[i - 1]);
  }
  for (let n = 0; n < 9; n++) assert.ok(dealShape(SHAPES_ONE, 3, n).id);
});

test('a plan is read with its colons, without them, and as headings', () => {
  for (const plan of [
    'THE TONE: play, it is gossip\nWHO SPEAKS: Drama, Logic\nTHE EXCHANGE:\nDrama to him: lies',
    '## THE TONE\n\nplay\n\n## WHO SPEAKS\n\nDrama, Logic\n\n## THE EXCHANGE\n\nDrama to him: lies',
    '**THE TONE:** play\n**WHO SPEAKS:** Drama, Logic\n**THE EXCHANGE:**\nDrama to him: lies',
  ]) {
    assert.deepEqual(parseCast(plan, people, [], [])?.speakers.map((s) => s.name), ['Drama', 'Logic']);
    assert.equal(sectionOf(plan, 'THE EXCHANGE'), 'Drama to him: lies');
    assert.equal(toneOf(plan, 1), 'play');
  }
});

test('a plan that is only an exchange still says who speaks', () => {
  assert.deepEqual(parseCast('HALF LIGHT to him: panics\n\nLOGIC to Half Light: denies it', people, [], [])?.speakers.map((s) => s.name), ['Half Light', 'Logic']);
});

test('a curly apostrophe in a heading is the same heading', () => {
  assert.equal(sectionOf('WHAT’S FUNNY: the hat', "WHAT'S FUNNY"), 'the hat');
});

test('the plan decides the tone; the stakes only when it does not', () => {
  assert.equal(toneOf('THE TONE: quiet, he is grieving', 0), 'quiet');
  assert.equal(toneOf(null, 0.9), 'quiet');
  assert.equal(toneOf('nothing said', 0.2), 'play');
});

test('habits are named when a thread has them, and not when it reads like the game', () => {
  const ours = Array.from({ length: 10 }, () => `So that's the shape of it, 71 rows over 14 days, ${'and more of the same '.repeat(6)}`);
  assert.equal(habits(ours).length, 6);
  const game = ['More.', 'Home?', 'What a *joke*!', 'Logic has a theory about the hat.', 'No one, don\'t ask.', 'You were high. No vow was made.', 'Him? *Him*?', 'Lunch.', 'Nobody knows.', 'It started with a hat, a borrowed one, and ended with a man explaining himself to a door.'];
  // Tiny lines all in a row are the one thing wrong with it; given room, nothing is.
  assert.deepEqual(habits(game).map((h) => /clipped/.test(h)), [true]);
  assert.deepEqual(habits(game.map((l) => `${l} ${'and he went on about it for a while '.repeat(2)}`)), []);
  assert.deepEqual(habits(['one']), []);
});

test('a scene that has given its beats is let go', () => {
  const e = (conv: number, beats: number): LedgerEntry => ({ conv, title: `T${conv}`, situation: '', first: 1, last: conv, beats: Array.from({ length: beats }, (_, i) => ({ turn: i, note: 'x' })) });
  assert.deepEqual(ledgerActive([e(1, 0), e(2, LEDGER_BEATS - 1), e(3, LEDGER_BEATS)]).map((x) => x.conv), [2]); // only the latest still going
});

test('the writer gets the last three exchanges, and before them only what he said', () => {
  const turns = Array.from({ length: 5 }, (_, i) => [{ who: 'You', text: `mine ${i}` }, { who: 'Logic', text: `theirs ${i}` }]).flat() as unknown as Turn[];
  const sent = recentHistory(turns).map((m) => m.content).join('\n');
  for (let i = 0; i < 5; i++) assert.ok(sent.includes(`mine ${i}`));
  assert.ok(!sent.includes('theirs 1') && sent.includes('theirs 2') && sent.includes('theirs 4'));
});

test('clipped lines are called out, even after a run of long ones', () => {
  const long = Array.from({ length: 28 }, () => 'word '.repeat(45));
  const clipped = Array.from({ length: 12 }, () => 'Hatless. Damp. Upright.');
  assert.ok(habits([...long, ...clipped]).some((h) => /clipped/.test(h)));
  assert.ok(!habits(Array.from({ length: 12 }, () => 'word '.repeat(20))).some((h) => /clipped|too long/.test(h)));
});

test('what the writer reads last has the shape, its lengths and the answer first when he asked', () => {
  const text = delivery({ tone: 'play', shape: SHAPES_PLAY[0]!, bits: ['LOGIC: What rationality...'], spoke: [], direct: true, voices: 3 });
  assert.match(text, /ROLL-CALL/);
  assert.match(text, /What rationality/);
  assert.match(text, /first or second line/);
  assert.match(text, /130 to 220 words/);
  assert.doesNotMatch(delivery({ tone: 'quiet', shape: SHAPES_QUIET[0]!, bits: [], spoke: [], direct: false, voices: 2 }), /comedy scene/);
});

const gameDb = 'data/disco-api/disco.db';
test('every line a shape points at is in the game', { skip: !existsSync(gameDb) }, () => {
  const bits = loadBits(gameDb);
  for (const s of [...SHAPES_PLAY, ...SHAPES_QUIET]) {
    assert.equal(bits[s.id]!.length, s.from.length);
    s.from.forEach(([, ids], i) => assert.equal(bits[s.id]![i]!.split('\n').length, ids.length, `${s.id} ${i}`));
  }
});

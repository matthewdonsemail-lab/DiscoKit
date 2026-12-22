import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localStamp, localTime, nags, nowForPrompt, raisedRest, saidAt, withoutNags } from './now.ts';
import type { Turn } from '../types/index.ts';

const Z = 'Asia/Tokyo';
const you = (at: string, text = 'hello'): Turn => ({ who: 'You', text, at });

test('the clock is his, not UTC', () => {
  const now = nowForPrompt([you('2026-12-22T06:30:00Z')], Date.parse('2026-12-22T06:37:00Z'), Z);
  assert.match(now, /Tuesday 22 December 2026, 15:37, afternoon/);
  assert.match(now, /last spoke here 7 minutes ago/);
  assert.match(now, /nothing is "tonight"/);
  assert.match(nowForPrompt([], Date.parse('2026-12-22T16:41:00Z'), Z), /Wednesday 23 December 2026, 01:41, the middle of the night/);
  assert.equal(localStamp('2026-12-22T16:41:00Z', Z), '2026-12-23 01:41');
  assert.equal(localTime('nonsense', Z), '');
});

test('a gap between messages is said, a run of them is not', () => {
  const a = you('2026-12-22T07:31:00Z'), b = you('2026-12-22T13:21:00Z'), c = you('2026-12-22T13:25:00Z');
  assert.equal(saidAt(b, a, Z), '[Tue 22 December, 22:21, 6 hours later] ');
  assert.equal(saidAt(c, b, Z), '');
  assert.match(nowForPrompt([a], Date.parse(b.at!), Z), /a new sitting/);
});

test('sending him to bed is caught, however it is put', () => {
  for (const t of [
    'Go to sleep.', 'Then sleep.', 'One thing: wash the cup, dry it, put it back. Then sleep.', 'Then put the kettle down and get some sleep.',
    'The hat, the coat, the tie -- and then you sleep.', 'Hang the coat up, or set the hat down and sleep.', 'Or do both: feed the cat, then sleep.',
    'Sleep two hours and the parrot will forgive you.', 'The ruling stands: sleep two hours.', 'Tired? Sleep. Down? Sleep.', 'Stop everything. Lie down.',
    'You should rest.', 'You need some sleep.', 'Call it a night.', 'Take a break, sire.', 'Close the laptop.', 'Leave it until tomorrow.', 'Do it in the morning.', 'That can wait until morning.', '[softly] Get some rest.',
  ]) assert.ok(nags(t), t);
});

test('talk that only mentions it is left alone', () => {
  for (const t of [
    'The cats are asleep on the piano.', 'The clock keeps going while you sleep.', 'This sofa refuses to lie down.', 'And the rest of the orchestra agrees.', 'The bakers are the ones who never sleep.',
    'You could juggle that and sleep after.', 'It is a tent, and you keep trying to sleep in it.', 'The rest is noise.', 'He made the bed and lied in it.', 'She eats one plum and lets the rest rot.', 'Wave to the band. Then the rest of the street.', 'We had breakfast, and then the kettle died.', "You'd call it a night out.", 'You sing when you need to eat.',
  ]) assert.ok(!nags(t), t);
});

test('only the sentence that nags goes, and only if he did not raise it', () => {
  assert.equal(withoutNags('Send the message. Then sleep.'), 'Send the message.');
  assert.equal(withoutNags('[sigh] Go to bed.'), '');
  assert.equal(withoutNags('Nobody asked you.'), 'Nobody asked you.');
  assert.ok(raisedRest('could I have a nap first'));
  assert.ok(!raisedRest('stop telling me to go to bed'));
  assert.ok(!raisedRest('they keep sending me to bed'));
  assert.ok(!raisedRest('I like this hat'));
});

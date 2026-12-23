// What may be sent as him: only words he's seen, only on his yes. Made-up content.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardSends, sending } from './sends.ts';
import { emptySettled, settledForPrompt, updateSettled } from '../../prompt/settled.ts';
import { ASKS, ORDERS } from '../../constants/patterns.ts';
import type { Turn } from '../../types/index.ts';

const PLAN = `THE WORK:\n- **Hatmaker** (X, 3 May): wants two hats. Draft: "I can do two, what's the size?"\nTHE ANSWER: done`;
const turns = [{ who: 'You', text: 'go through my messages', plan: PLAN }] as unknown as Turn[];
const send = (text: string) => ({ command: `log twitter dm --account x --userId 1 --text "${text}" --approvedBy matt --live` });
const tryIt = async (said: string, args: Record<string, unknown>, name = 'bash') => {
  let ran = false;
  const out = await guardSends(async () => { ran = true; return 'sent'; }, turns, said)(name, args);
  return { ran, out };
};

test('the words he saw go out when he says so', async () => {
  assert.ok((await tryIt('yeah send it', send("I can do two, what's the size?"))).ran);
});
test('other words, or no yes, stay', async () => {
  assert.match((await tryIt('yeah send it', send('Three hats, final offer'))).out, /hasn't seen these words/);
  assert.ok(!(await tryIt('yes', send('two'))).ran, 'a piece of a draft');
  assert.ok(!(await tryIt('ok cool', send("I can do two, what's the size?"))).ran, 'ok is not a yes to sending');
  assert.match((await tryIt('who is that', send("I can do two, what's the size?"))).out, /hasn't said to send/);
  assert.ok(!(await tryIt("don't send it", send("I can do two, what's the size?"))).ran);
});
test('through the log server too', async () => {
  assert.ok(!(await tryIt('yes', { server: 'log', tool: 'telegramSendLive', arguments: { chat: 'a', text: 'surprise' } }, 'mcp_call')).ran);
});
test('several at once are looked at one by one', () => {
  assert.equal(sending('bash', { command: 'log telegram send --text "a" --live; log telegram send --text "b" --live' }), '');
});
test('everything that only reads runs', async () => {
  for (const command of ['log telegram chats --account a', 'log telegram send --chat a --text "dry run"', 'ls']) assert.ok((await tryIt('hm', { command })).ran, command);
});
test('what he asked for stays owed until the plan lets it go', () => {
  const one = updateSettled(emptySettled(), 'STILL OWED:\n- answer the hatmaker\nTHE ANSWER: x', 1).settled;
  assert.deepEqual(one.owed, ['answer the hatmaker']);
  assert.match(settledForPrompt(one), /STILL OWED[\s\S]*answer the hatmaker/);
  assert.deepEqual(updateSettled(one, 'THE ANSWER: x', 2).settled.owed, ['answer the hatmaker']);
  assert.deepEqual(updateSettled(one, 'STILL OWED: none\nTHE ANSWER: x', 3).settled.owed, []);
});
test('orders are heard as orders', () => {
  for (const t of ['fucking build what I asked', 'remove the old hats from the tool', 'who was messaging me on there', 'go through my unopened messages', 'send them']) assert.ok(ASKS.test(t) || ORDERS.test(t), t);
  for (const t of ['I feel strange today', 'the kite is red']) assert.ok(!ORDERS.test(t), t);
});

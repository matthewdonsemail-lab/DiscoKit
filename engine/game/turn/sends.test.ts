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
const voice = (pass: boolean, asked: string[] = []) => ({ ask: async (a: { to?: string; text?: string }) => { asked.push(`${a.to}: ${a.text}`); return { text: pass ? 'PASS' : 'FAIL reads like an AI', passed: pass ? [a.text!] : [] }; } });
const tryIt = async (said: string, args: Record<string, unknown>, name = 'bash', v = voice(true)) => {
  let ran = false;
  const out = await guardSends(async () => { ran = true; return 'sent'; }, turns, said, v)(name, args);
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
test('nothing goes out that the voice tool refuses, on any platform', async () => {
  const words = "I can do two, what's the size?";
  const asked: string[] = [];
  const no = await tryIt('yeah send it', send(words), 'bash', voice(false, asked));
  assert.ok(!no.ran);
  assert.match(no.out, /voice tool[\s\S]*reads like an AI/);
  assert.deepEqual(asked, [`Hatmaker: ${words}`]);
  for (const tool of ['linkedinMessageLive', 'telegramSendLive', 'gmailReplyLive', 'discordSendLive']) assert.ok(!(await tryIt('yes', { server: 'log', tool, arguments: { text: words } }, 'mcp_call', voice(false))).ran, tool);
});
test('past the gate only when he says so, and only what he has seen', async () => {
  const over = (text: string) => ({ command: `${send(text).command} --overGate` });
  const words = "I can do two, what's the size?";
  assert.match((await tryIt('yeah send it', over(words))).out, /only he can say to go over/);
  assert.ok(!(await tryIt('yes', { server: 'log', tool: 'twitterDmLive', arguments: { text: words, skipStyleCheck: true } }, 'mcp_call')).ran);
  assert.ok((await tryIt('send it, go over the gate', over(words), 'bash', voice(false))).ran);
  assert.ok((await tryIt('go over the gate', over(words), 'bash', voice(false))).ran);
  assert.ok(!(await tryIt("don't go over the gate", over(words), 'bash', voice(false))).ran);
  assert.ok(!(await tryIt('go over the gate', over('never seen'), 'bash', voice(false))).ran);
});
test('through the log server too', async () => {
  assert.ok(!(await tryIt('yes', { server: 'log', tool: 'telegramSendLive', arguments: { chat: 'a', text: 'surprise' } }, 'mcp_call')).ran);
});
test('several at once are looked at one by one', () => {
  assert.equal(sending('bash', { command: 'log telegram send --text "a" --live; log telegram send --text "b" --live' }), '');
});
test('a note with a connection, and typing in the browser, are sends', () => {
  assert.equal(sending('bash', { command: 'log linkedin connect --note "hello you" --live' }), 'hello you');
  assert.equal(sending('bash', { command: 'log repl type e4 "hello you" --live' }), '');
  assert.equal(sending('bash', { command: 'log repl click e4 --live' }), null);
  assert.equal(sending('mcp_call', { server: 'log', tool: 'logGet', arguments: { name: 'twitterDmLive' } }), null);
  assert.equal(sending('mcp_call', { server: 'log', tool: 'repl', arguments: { code: 'twitterDmLive({})' } }), '');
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

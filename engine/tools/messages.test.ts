// The message tools and the way a long answer comes back. Made-up people throughout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMessageTools, whereItStands } from './messages.ts';
import { PLAYER } from '../config/player.ts';
import { fitted } from './bash.ts';

const CHATS = [
  { id: 'user:1', kind: 'user', title: 'Olive Grocer', unread: 3, lastAt: '2026-05-02T10:00:00Z', last: 'are the\nplums in' },
  { id: 'user:2', kind: 'user', title: 'Kite Shop', unread: 0, lastAt: '2026-05-04T10:00:00Z', last: 'ok' },
  { id: 'user:777000', kind: 'user', title: 'Telegram', unread: 1, lastAt: '2026-05-05T10:00:00Z', last: 'Login code: 00000' },
  { id: 'user:3', kind: 'user', title: 'New Person', unread: 1, lastAt: '2026-05-05T10:00:00Z', last: '[messageActionContactSignUp]' },
  { id: 'channel:4', kind: 'supergroup', title: 'Pigeon Club', unread: 900, lastAt: '2026-05-05T10:00:00Z', last: 'coo' },
];
const THREADS = [
  { type: 'oneToOne', with: [{ handle: 'hatmaker' }], lastAt: '2026-05-03T10:00:00Z', lastFromMe: false, lastText: 'can you make two?', unread: true },
  { type: 'oneToOne', with: [{ handle: 'baker' }], lastAt: '2026-05-01T10:00:00Z', lastFromMe: false, lastText: 'thanks', unread: false },
  { type: 'oneToOne', with: [{ handle: 'answered' }], lastAt: '2026-05-06T10:00:00Z', lastFromMe: true, lastText: 'done', unread: false },
];
const both = () => ({ telegram: 'tg', twitter: 'x' });

test('both platforms in one list, newest first, without service chats, notices or people already answered', async () => {
  const out = await createMessageTools(async (a) => (a[0] === 'telegram' ? { chats: CHATS } : { threads: THREADS }), both).waiting();
  assert.ok(out.indexOf('hatmaker') < out.indexOf('Olive Grocer') && out.indexOf('Olive Grocer') < out.indexOf('baker'));
  assert.match(out, /UNOPENED, newest first \(2 people\)[\s\S]*can be his own/);
  assert.match(out, /are the plums in/);
  assert.match(out, /Pigeon Club/);
  for (const no of ['Login code', 'New Person', 'answered', 'Kite Shop']) assert.ok(!out.includes(no), no);
});

test('one platform failing says so and still gives the other', async () => {
  const out = await createMessageTools(async (a) => { if (a[0] === 'telegram') throw new Error('network dropped'); return { threads: THREADS }; }, both).waiting();
  assert.match(out, /Telegram \(tg\): could not be read just now: network dropped/);
  assert.match(out, /hatmaker/);
});

test('one platform asked for, only that one read', async () => {
  const asked: string[] = [];
  await createMessageTools(async (a) => { asked.push(a[0]!); return { chats: [] }; }, both).waiting({ platform: 'Telegram' });
  assert.deepEqual(asked, ['telegram']);
});

test('a chat, oldest first, with his side marked', async () => {
  const out = await createMessageTools(async () => ({ messages: [{ time: '2026-05-01T10:00:00Z', fromMe: true, text: 'hello' }, { time: '2026-05-01T10:01:00Z', senderId: 'hatmaker', fromMe: false, text: 'two hats?' }] }), both).with({ platform: 'x', who: '@hatmaker' });
  assert.match(out, new RegExp(`${PLAYER.toUpperCase()}: hello\\n.*hatmaker: two hats\\?`));
});

test('an emoji is read with what it answers', () => {
  const said = [{ mine: false, who: 'hatmaker', text: 'hats are 3K now?' }, { mine: true, who: 'ME', text: 'the shop is 3K' }, { mine: true, who: 'ME', text: "we'll rename it" }, { mine: false, who: 'hatmaker', text: ':(' }];
  assert.match(whereItStands(said), /hatmaker wrote last: ":\(", answering ME, who had written: "the shop is 3K" "we'll rename it"\./);
  assert.match(whereItStands(said.slice(0, 1)), /hatmaker wrote last: "hats are 3K now\?"\./);
  assert.equal(whereItStands([]), '');
});

test('a message that never opened says so, not its error', async () => {
  const out = await createMessageTools(async () => ({ messages: [{ time: '2026-05-01T10:00:00Z', senderId: 'hatmaker', fromMe: false, text: '(could not open: Crypto error)' }] }), both).with({ platform: 'x', who: 'hatmaker' });
  assert.match(out, /can't be opened/);
  assert.ok(!out.includes('Crypto'));
});

test('an answer too long to send back is kept whole, and says where', () => {
  const out = fitted(`${'line of help\n'.repeat(3000)}the plum command`);
  assert.match(out, /THIS WAS CUT/);
  const file = /All of it is in (\S+): /.exec(out)![1]!;
  assert.match(readFileSync(file, 'utf8'), /the plum command$/);
  assert.equal(fitted(`a${' '.repeat(400)}b`), 'a  b');
});

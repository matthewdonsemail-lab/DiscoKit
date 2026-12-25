// He cuts in on the voices while they talk, and after: the real room, floor, agents, thread and
// transcript, with a stand-in for SubQ on this computer. Nothing is sent to SubQ.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import type { ChatMessage } from '../../types/index.ts';

const asked: { name: string; text: string }[] = [];
let answer: (name: string, text: string) => string | Promise<string> = () => '{"want":0}';
const server = createServer((req, res) => {
  let raw = '';
  req.on('data', (d) => (raw += d)).on('end', async () => {
    const { messages } = JSON.parse(raw) as { messages: ChatMessage[] };
    const text = String(messages.findLast((m) => m.role === 'user')!.content);
    const name = /You are (\w+)/.exec(String(messages[0]!.content))![1]!;
    asked.push({ name, text });
    const content = await answer(name, text);
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
  });
});
let dir = '';
type Mods = { room: typeof import('./room.ts'); voices: typeof import('./voices.ts'); steering: typeof import('./steering.ts'); schema: typeof import('../store/schema.ts'); transcript: typeof import('./transcript.ts') };
let mods: Mods;
before(async () => {
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  process.env.SUBQ_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.SUBQ_API_KEY = 'test';
  dir = mkdtempSync(resolve(tmpdir(), 'room-'));
  (await import('../../subq/index.ts')).setSubqRepo(dir); // no .env.local there, so never the real key
  mods = { room: await import('./room.ts'), voices: await import('./voices.ts'), steering: await import('./steering.ts'), schema: await import('../store/schema.ts'), transcript: await import('./transcript.ts') };
});
after(() => { server.closeAllConnections(); server.close(); for (const db of dbs) db.close(); rmSync(dir, { recursive: true, force: true }); });

const dbs: { close(): void }[] = [];
const NAMES = ['Logic', 'Drama'];
const later = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

// The two of them, with their opening lines said.
function sit() {
  const own = mkdtempSync(resolve(dir, 'g-'));
  const db = mods.schema.openLifeDb(own);
  dbs.push(db);
  db.exec("insert into threads (id, startedAt) values (1, 'now')");
  const skills = NAMES.map((name) => ({ id: name.toLowerCase(), name, attribute: 'Intellect', portrait: 'x.png' }));
  const cast = new Map(skills.map((s) => [s.id, { lines: [], score: () => [] }]));
  const spoke: string[] = [];
  const events: { type: string; [k: string]: unknown }[] = [];
  const ctx = {
    repo: own,
    init: () => ({ skills, db, cast, cards: {} }),
    voice: { log: () => {}, timesOf: () => null, speak: async (_w: string, text: string, _r: unknown, _h: unknown, _s: unknown, wanted: () => boolean) => { await later(15); if (!wanted()) throw new Error('no'); spoke.push(text); return `/v/${spoke.length}.mp3`; } },
  };
  const steering = mods.steering.createSteering({ stays: true });
  const emit = (e: unknown) => void events.push(e as (typeof events)[number]);
  const speaker = mods.voices.createSpeaker({ ctx, me: { levelOf: () => 3 } } as never, { threadId: 1, seq: 0, turn: 1, thinking: null, passives: new Map(), check: null, streamed: true, emit, timing: [] });
  steering.onUnsay((n) => { speaker.unsay(n); emit({ type: 'cut', heard: n }); });
  speaker.say({ skill: 'Logic', text: 'It is the kettle.' });
  speaker.say({ skill: 'Drama', text: 'Nay, the lamp, sire!' });
  let again = 0;
  const open = () => mods.room.openRoom({
    ctx, speakers: skills, names: NAMES, speaker, turns: [], about: 'what broke', plan: null, asked: false, now: '', tone: 'play', failed: () => false,
    call: async () => '', emit, timing: [], onPlan: () => {}, steering, steered: [],
    heard: (text: string, n?: number) => { if (n != null) steering.unsay(n); speaker.heard(text); emit({ type: 'steered', text }); }, again: () => { again++; },
  } as never);
  const thread = () => (db.prepare('select who, text from turns order by seq, id').all() as { who: string; text: string }[]).map((t) => `${t.who}: ${t.text}`);
  return { steering, speaker, open, events, spoke, thread, again: () => again, transcript: () => mods.transcript.readTranscript(own, 1).map((t) => t.text) };
}
const bid = (line: string) => JSON.stringify({ want: 9, to: 'him', line });

test('he cuts in while they are still at it: what he had not heard is gone, and they answer him', async () => {
  const t = sit();
  let cut = false;
  answer = async (name, text) => {
    if (/cutting in/.test(text)) return name === 'Drama' ? bid('Forgive me, it was thy lamp alone.') : '{"want":0}';
    if (cut) return '{"want":0}';
    if (!t.speaker.voices[2]) return name === 'Logic' ? bid('A lamp cannot boil.') : '{"want":0}';
    cut = true;
    setTimeout(() => assert.equal(t.steering.say('i meant the other lamp', 2), true), 5);
    await later(40);
    return '{"want":0}';
  };
  const room = await t.open();
  assert.deepEqual(t.thread(), ['Logic: It is the kettle.', 'Drama: Nay, the lamp, sire!', 'You: i meant the other lamp', 'Drama: Forgive me, it was thy lamp alone.']);
  assert.deepEqual(t.transcript(), ['It is the kettle.', 'Nay, the lamp, sire!', 'Forgive me, it was thy lamp alone.']);
  assert.ok(asked.some((a) => /cutting in on Drama saying "Nay, the lamp, sire!": i meant the other lamp/.test(a.text) && !a.text.includes('A lamp cannot boil')));
  const order = t.events.map((e) => e.type).filter((x) => x === 'cut' || x === 'steered');
  assert.deepEqual(order, ['cut', 'steered']);
  t.steering.leave();
  await room.stay();
});

test('he cuts in after they have finished writing it: the same voices are still there', async () => {
  const t = sit();
  answer = () => '{"want":0}';
  const room = await t.open();
  const staying = room.stay();
  await later(50);
  assert.equal(t.steering.staying, true);
  // Neither wants to. One does anyway.
  answer = (_n, text) => (/Staying out isn't a choice/.test(text) ? bid('Then it is the fuse.') : '{"want":0}');
  assert.equal(t.steering.say('it was neither', 1), true);
  assert.equal(room.talking(), true);
  while (room.talking()) await later(10);
  const said = t.thread();
  assert.deepEqual(said.slice(0, 2), ['Logic: It is the kettle.', 'You: it was neither']);
  assert.match(said[2]!, /: Then it is the fuse\.$/);
  assert.equal(said.length, 3);
  assert.equal(t.again(), 1); // his options come again
  await Promise.all(t.speaker.spoken);
  assert.ok(!t.spoke.includes('Nay, the lamp, sire!') || t.spoke.length === 3); // one already being made is let finish
  // Something new to be done is a turn of its own: it ends where he'd heard to.
  assert.equal(t.steering.say('fix the lamp', 2), false);
  t.steering.leave(1);
  await staying;
  assert.deepEqual(t.thread(), ['Logic: It is the kettle.', 'You: it was neither']);
  assert.equal(t.steering.say('hello', 1), false);
});

test('he goes on to something else while one of them is still thinking: nobody waits for it', async () => {
  const t = sit();
  answer = async () => { await later(5000); return bid('Late.'); };
  const from = Date.now();
  const opened = t.open();
  setTimeout(() => t.steering.leave(1), 60);
  const room = await opened;
  await room.stay();
  assert.ok(Date.now() - from < 2000);
  assert.deepEqual(t.thread(), ['Logic: It is the kettle.']);
});

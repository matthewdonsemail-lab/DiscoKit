// The streamed reply's rules (plans/engine/subq/stream_lines.md), run against the real request
// code with a stand-in for SubQ on this computer. Nothing is sent to SubQ.
import assert from 'node:assert/strict';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { ChatMessage } from '../types/index.ts';

type Body = { messages: ChatMessage[]; stream?: boolean; stream_options?: unknown; prompt_cache_key?: string; reasoning_effort?: string };
type Answer = (res: ServerResponse, body: Body) => void | Promise<void>;
const answers: Answer[] = [];
const asked: Body[] = [];
const server = createServer((req, res) => {
  let raw = '';
  req.on('data', (d) => (raw += d)).on('end', () => {
    asked.push(JSON.parse(raw) as Body);
    const next = answers.shift();
    if (!next) return void res.writeHead(500).end('asked more often than the test expected');
    void next(res, asked.at(-1)!);
  });
});
type Subq = typeof import('./index.ts');
let subq: Subq;
before(async () => {
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  process.env.SUBQ_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.SUBQ_API_KEY = 'test';
  subq = await import('./index.ts'); // after SUBQ_URL is set: it's read once
  subq.setSubqRepo(import.meta.dirname); // no .env.local here, so never the real key
});
after(() => { server.closeAllConnections(); server.close(); });

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const chunk = (res: ServerResponse, delta: unknown, more: object = {}) => res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, ...more }] })}\n\n`);
const open = (res: ServerResponse) => res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
const finish = (res: ServerResponse) => {
  chunk(res, {}, { finish_reason: 'stop' });
  res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 900, completion_tokens: 40, prompt_tokens_details: { cached_tokens: 800 } } })}\n\n`);
  res.end('data: [DONE]\n\n');
};
const LINES = [
  { skill: 'Logic', text: 'Four "projects" {since} March, [each] one: C:\\stopped.' },
  { skill: 'Volition', text: 'One thing — tonight. Né? 🎲' },
  { skill: 'Empathy', text: 'You go quiet.' },
];
const REPLY = JSON.stringify({ lines: LINES, options: [{ text: 'Fine.' }], thought: null });
const whole = (text: string, size = 5): Answer => async (res) => {
  open(res);
  chunk(res, { role: 'assistant', content: null, reasoning: null });
  for (let i = 0; i < text.length; i += size) chunk(res, { content: text.slice(i, i + size) });
  finish(res);
};

const ask = async (...replies: Answer[]) => {
  answers.push(...replies);
  asked.length = 0;
  const said: { text?: string; at: number }[] = [];
  const failed: string[] = [];
  const messages: ChatMessage[] = [{ role: 'system', content: 'the prefix' }, { role: 'user', content: 'hello' }];
  const run = subq.streamLines({
    messages,
    ask: (onText) => subq.savant(messages, 100, null, null, onText),
    again: (retry, onText) => subq.savant(retry, 100, null, null, onText),
    onLine: (l) => said.push({ text: l.text, at: Date.now() }),
    onFail: (out) => failed.push(String(out.finish)),
  });
  const result = await run.then((r) => ({ ...r, error: null }), (error: Error) => ({ reply: null, out: null, error }));
  return { ...result, said, failed, texts: said.map((s) => s.text), end: Date.now() };
};
const texts = LINES.map((l) => l.text);

test('a line is shown while the next is still being written', async () => {
  const r = await ask(async (res) => {
    open(res);
    chunk(res, { content: `{"lines":[${JSON.stringify(LINES[0])},` });
    await sleep(400);
    chunk(res, { content: `${JSON.stringify(LINES[1])}],"options":[]}` });
    finish(res);
  });
  assert.deepEqual(r.texts, texts.slice(0, 2));
  assert.ok(r.end - r.said[0].at >= 350, `shown ${r.end - r.said[0].at} ms before the end`);
});

test('however the text is cut up, every line is shown once, in order', async () => {
  for (let size = 1; size <= 9; size++) {
    const r = await ask(whole(REPLY, size));
    assert.deepEqual(r.texts, texts, `pieces of ${size}`);
    assert.equal(r.reply!.options!.length, 1);
  }
});

test('pieces of the stream split anywhere, even inside a letter, read the same', async () => {
  const r = await ask(async (res) => {
    open(res);
    const bytes = Buffer.from(`: ping\r\n\r\ndata: ${JSON.stringify({ choices: [{ delta: { content: REPLY } }] })}\r\n\r\ndata: [DONE]\r\n\r\n`);
    for (let i = 0; i < bytes.length; i += 7) { res.write(bytes.subarray(i, i + 7)); if (i % 70 === 0) await sleep(1); }
    res.end();
  });
  assert.deepEqual(r.texts, texts);
});

test('a slip in the JSON: what came before it is shown at once, the rest once it is mended', async () => {
  const slip = REPLY.replace('"text":"You go quiet."', '"text":"You go quiet.",');
  const r = await ask(whole(slip));
  assert.deepEqual(r.texts, texts);
  assert.equal(asked.length, 1);
});

test('a reply cut off after two lines is asked for again, and only the rest is shown', async () => {
  const r = await ask(async (res) => {
    open(res);
    chunk(res, { content: `{"lines":[${JSON.stringify(LINES[0])},${JSON.stringify(LINES[1])},{"skill":"Emp` });
    await sleep(50);
    res.destroy();
  }, whole(REPLY));
  assert.deepEqual(r.texts, texts);
  assert.deepEqual(r.failed, ['cut']);
  assert.match(String(asked[1].messages.at(-1)!.content), /first 2 lines have already been said/);
});

test('a stream that ends without [DONE] counts as cut off', async () => {
  const r = await ask((res) => { open(res); chunk(res, { content: REPLY }); res.end(); }, whole(REPLY));
  assert.equal(asked.length, 2);
  assert.deepEqual(r.texts, texts);
});

test('cut off twice: the lines said stand, and the turn is not an error', async () => {
  const cut: Answer = async (res) => { open(res); chunk(res, { content: `{"lines":[${JSON.stringify(LINES[0])},` }); await sleep(30); res.destroy(); };
  const r = await ask(cut, cut);
  assert.equal(r.error, null);
  assert.deepEqual(r.texts, texts.slice(0, 1));
  assert.deepEqual(r.reply!.options, []);
});

test('nothing readable twice: an error, and nothing was shown', async () => {
  const r = await ask(whole('no.'), whole('still no.'));
  assert.match(r.error!.message, /did not parse twice/);
  assert.deepEqual(r.texts, []);
});

test('lookups arrive in pieces and come out whole, with the usage and the first word\'s time', async () => {
  answers.push(async (res) => {
    open(res);
    await sleep(60);
    chunk(res, { reasoning: 'sealed', tool_calls: [{ index: 0, id: 'a', type: 'function', function: { name: 'bash', arguments: '{"comm' } }] });
    chunk(res, { tool_calls: [{ index: 1, id: 'b', type: 'function', function: { name: 'read', arguments: '{}' } }, { index: 0, function: { arguments: 'and":"ls"}' } }] });
    finish(res);
  });
  const out = await subq.savant([{ role: 'user', content: 'x' }], 100, []);
  assert.deepEqual(out.message.tool_calls!.map((c) => [c.id, c.function!.name, c.function!.arguments]), [['a', 'bash', '{"command":"ls"}'], ['b', 'read', '{}']]);
  assert.equal(out.message.reasoning, 'sealed');
  assert.equal(out.usage.prompt_tokens_details!.cached_tokens, 800);
  assert.ok(out.firstMs! >= 50);
});

test('the same start always carries the same cache key; a different start, another', async () => {
  const one = (start: string, then: string) => async () => { answers.push(whole('ok')); await subq.savant([{ role: 'system', content: start }, { role: 'user', content: then }], 100); return asked.at(-1)!.prompt_cache_key; };
  const [a, b, c] = [await one('life', 'hi')(), await one('life', 'and then')(), await one('other', 'hi')()];
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('an API that answers in one piece, or refuses stream_options, still works', async () => {
  const refuse: Answer = (res) => { res.writeHead(400).end('Unknown parameter: stream_options'); };
  const json: Answer = (res) => { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { content: REPLY }, finish_reason: 'stop' }], usage: {} })); };
  const r = await ask(refuse, json);
  assert.deepEqual(r.texts, texts);
  assert.ok(asked[0].stream_options && !asked[1].stream_options);
});

test('it asks for little reasoning, and drops that if the API refuses it', async () => {
  answers.push((res) => { res.writeHead(400).end('Unsupported parameter: reasoning_effort'); }, whole('ok'));
  assert.equal((await subq.savant([{ role: 'user', content: 'x' }], 100)).text, 'ok');
  assert.equal(asked.at(-2)!.reasoning_effort, 'low');
  assert.equal(asked.at(-1)!.reasoning_effort, undefined);
});

test('a reply with options but no lines is asked for again, never taken as an answer', async () => {
  const none = JSON.stringify({ lines: [], options: [{ text: 'Fine.' }], thought: null });
  const r = await ask(whole(none), whole(REPLY));
  assert.deepEqual(r.texts, texts);
  assert.equal(r.failed.length, 1);
  assert.match(String(asked[1].messages.at(-1)!.content), /no lines in it/);
  assert.match(String((await ask(whole(none), whole(none))).error), /send it again/);
});

test('when the voices can open the talk themselves, it keeps the options and does not ask twice', async () => {
  answers.push(whole(JSON.stringify({ options: [{ text: 'Fine.' }] })));
  asked.length = 0;
  let kept = 0;
  const messages: ChatMessage[] = [{ role: 'user', content: 'hello' }];
  const send = (m: ChatMessage[]) => (onText: Parameters<typeof subq.savant>[4]) => subq.savant(m, 100, null, null, onText);
  const { reply } = await subq.streamLines({ messages, ask: send(messages), again: (m, t) => send(m)(t), onLine: () => assert.fail('there was none'), onFail: () => void kept++, linesMust: false });
  assert.deepEqual([reply.lines, reply.options?.length, kept, asked.length], [[], 1, 1, 1]);
});

test('a line in the wrong wrapping is still a line', async () => {
  const want = [['Logic', 'One.'], ['Drama', 'Two: sire.']];
  for (const body of [
    { lines: ['LOGIC — One.', 'DRAMA [Easy: Success] — Two: sire.'] },
    { lines: ['**Logic**: One.', 'Drama -- Two: sire.'] },
    { lines: [{ who: 'Logic', line: 'One.' }, { voice: 'Drama', text: 'Two: sire.' }] },
    { lines: [{ Logic: 'One.' }, { Drama: 'Two: sire.' }] },
    { voices: [{ skill: 'Logic', text: 'One.' }, { skill: 'Drama', text: 'Two: sire.' }] },
    { lines: 'LOGIC — One.\nDRAMA — Two: sire.' },
  ]) {
    const r = await ask(whole(JSON.stringify({ ...body, options: [] })));
    assert.deepEqual(r.reply?.lines?.map((l) => [String(l.skill).toLowerCase(), l.text]), want.map(([a, b]) => [a.toLowerCase(), b]), JSON.stringify(body));
    assert.equal(r.said.length, 2);
  }
});

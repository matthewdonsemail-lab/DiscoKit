import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createVoiceAgent } from './voiceAgent.ts';
import { createWorkshop, looksOnly } from './workshop.ts';
import type { ChatMessage, SavantResult, ToolCall, ToolDefinition } from '../types/index.ts';

const calls = (...cs: [string, Record<string, unknown>][]): ToolCall[] => cs.map(([name, args], i) => ({ id: `c${i}`, function: { name, arguments: JSON.stringify(args) } }));
const says = (text: string, tool_calls?: ToolCall[]): SavantResult => ({ text, usage: { prompt_tokens: 10, completion_tokens: 2 }, finish: 'stop', message: { content: text, tool_calls } });
const later = (ms = 5) => new Promise<void>((ok) => setTimeout(ok, ms));

// SubQ, answering from a script; what it was sent is kept.
const subq = (...answers: (SavantResult | (() => Promise<SavantResult>))[]) => {
  const sent: { messages: ChatMessage[]; tools: readonly ToolDefinition[] | null }[] = [];
  const send = async (messages: ChatMessage[], _max: number, tools: readonly ToolDefinition[] | null = null) => {
    sent.push({ messages, tools });
    const a = answers.shift() ?? says('{"want":0}');
    return typeof a === 'function' ? a() : a;
  };
  return { sent, send };
};
const voice = (send: ReturnType<typeof subq>['send'], over: Partial<Parameters<typeof createVoiceAgent>[0]> = {}) =>
  createVoiceAgent({ name: 'Logic', system: 'You are Logic.', workshop: createWorkshop(async (n) => `${n} found it`, () => false), maxTokens: 100, longest: 2000, send, ...over });

describe('a voice as an agent of its own', () => {
  it('goes and looks, then answers from what it found', async () => {
    const s = subq(says('', calls(['read', { path: 'a.txt', about: 'reading a' }], ['web_search', { query: 'b' }])), says('{"line":"found"}'));
    const jobs: string[] = [];
    const v = voice(s.send, { onCall: (j) => void jobs.push(`> ${j.doing}`), onResult: (j, r) => void jobs.push(`< ${r}`) });
    assert.equal(await v.ask('Well?'), '{"line":"found"}');
    assert.equal(jobs.length, 4);
    assert.equal(jobs[0], '> Reading a');
    const [first, second] = s.sent;
    assert.deepEqual(first.messages, [{ role: 'system', content: 'You are Logic.' }, { role: 'user', content: 'Well?' }]);
    assert.ok(first.tools!.length > 5);
    assert.deepEqual(second.messages.slice(2).map((m) => m.role), ['assistant', 'tool', 'tool']);
    assert.equal(second.messages[3].content, 'read found it');
  });
  it('remembers: asked again, it is told only what is new', async () => {
    const s = subq(says('one'), says('two'));
    const v = voice(s.send);
    await v.ask('first');
    assert.equal(await v.ask('second'), 'two');
    assert.deepEqual(s.sent[1].messages.map((m) => m.content), ['You are Logic.', 'first', 'one', 'second']);
  });
  it('puts its calls through something of its own (log\'s guides)', async () => {
    let made = 0;
    const shop = createWorkshop(async (n) => n, () => false, (call) => { const id = ++made; return async (n, a) => `${id} ${await call(n, a)}`; });
    const run = async (name: string) => { const s = subq(says('', calls(['read', { path: 'a' }])), says('ok')); await voice(s.send, { name, workshop: shop }).ask('go'); return s.sent[1].messages.at(-1)!.content; };
    assert.deepEqual([await run('Logic'), await run('Drama'), await run('Logic')], ['1 read', '2 read', '1 read']);
  });
  it('hears the others while it is still working', async () => {
    const s = subq(says('', calls(['read', { path: 'a' }])), says('{"line":"after"}'));
    const v = voice(s.send, { workshop: createWorkshop(async () => { await later(30); return 'slow'; }, () => false) });
    const answer = v.ask('go');
    await later(10);
    v.hear('Drama says: hurry');
    assert.equal(await answer, '{"line":"after"}');
    assert.equal(s.sent[1].messages.at(-1)!.content, 'Drama says: hurry');
  });
  it('is let go of when it takes too long, and says so when SubQ fails; and can be asked again', async () => {
    const s = subq(() => new Promise(() => {}), async () => { throw new Error('SubQ 502'); }, says('back'));
    const v = voice(s.send, { longest: 30 });
    await assert.rejects(v.ask('a'));
    await assert.rejects(v.ask('b'), /502/);
    assert.equal(await v.ask('c'), 'back');
  });
  it('is stopped going in circles, and from changing things without a job', async () => {
    const again = says('', calls(['read', { path: 'a' }]));
    const s = subq(again, again, again, says('', calls(['write', { path: 'x', content: 'y' }])), says('ok'));
    let ran = 0;
    const v = voice(s.send, { workshop: createWorkshop(async () => { ran++; return 'x'; }, () => false) });
    await v.ask('go');
    assert.equal(ran, 2);
    assert.match(String(s.sent[3].messages.at(-1)!.content), /exact call twice/);
    assert.match(String(s.sent[4].messages.at(-1)!.content), /weren't given a job/);
  });
});

describe('one computer, several voices', () => {
  it('knows looking from changing', () => {
    for (const [n, a] of [['read', {}], ['web_search', {}], ['bash', { command: 'cat a.txt | head' }], ['bash', { command: 'log telegram read ana' }], ['mcp_call', { server: 'log', tool: 'telegramRead' }]] as const) assert.ok(looksOnly(n, a), JSON.stringify(a));
    for (const [n, a] of [['write', {}], ['edit', {}], ['reload', {}], ['treg_call', {}], ['bash', { command: 'rm a' }], ['bash', { command: 'log telegram send ana --text "hi" --live' }], ['bash', { command: 'log telegram read ana > a' }], ['bash', { command: 'log harness on' }], ['mcp_call', { server: 'log', tool: 'telegramSendLive' }], ['mcp_call', { server: 'aside', tool: 'exec' }]] as const) assert.ok(!looksOnly(n, a), JSON.stringify(a));
  });
  it('looks side by side, changes one at a time, and reloads once nobody is busy', async () => {
    const log: string[] = [];
    const w = createWorkshop(async (n, a) => { log.push(`+${n}${a.k ?? ''}`); await later(); log.push(`-${n}${a.k ?? ''}`); return ''; }, () => true);
    w.start('A'); w.start('B');
    const reload = w.run('A', 'reload', {});
    await Promise.all([w.run('B', 'read', { k: 1 }), w.run('B', 'read', { k: 2 })]);
    await Promise.all([w.run('B', 'edit', { k: 1 }), w.run('B', 'edit', { k: 2 })]);
    assert.deepEqual(log, ['+read1', '+read2', '-read1', '-read2', '+edit1', '-edit1', '+edit2', '-edit2']);
    w.finish('B');
    await reload;
    assert.equal(log.at(-1), '-reload');
  });
});

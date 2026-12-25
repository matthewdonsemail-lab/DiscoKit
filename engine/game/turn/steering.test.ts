// Steering a turn that's going, and saying what's being done. Made-up content; nothing is sent.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSteering, STEERED } from './steering.ts';
import { openFloor, type Said } from './floor.ts';
import { guardSends } from './sends.ts';
import { savantWithTools, type Live } from '../../subq/withTools.ts';
import { createVoiceAgent } from '../../agents/voiceAgent.ts';
import { createWorkshop } from '../../agents/workshop.ts';
import { CUT_IN, voiceAsk, type Bid } from '../../prompt/floor.ts';
import { KEEP_TELLING, SAY_FIRST } from '../../tools/tell.ts';
import type { ChatMessage, SavantResult, ToolCall, ToolDefinition, Turn, TurnEvent } from '../../types/index.ts';

const later = (ms = 5) => new Promise<void>((ok) => setTimeout(ok, ms));
type C = [string, Record<string, unknown>];
let n = 0;
const says = (text: string, ...cs: C[]): SavantResult => ({ text, usage: { prompt_tokens: 1, completion_tokens: 1 }, finish: 'stop', message: { content: text, tool_calls: cs.map(([name, args]): ToolCall => ({ id: `c${n++}`, function: { name, arguments: JSON.stringify(args) } })) } });
const model = (...answers: (SavantResult | (() => SavantResult))[]) => {
  const sent: ChatMessage[][] = [];
  const offered: string[][] = [];
  const ask = async (messages: ChatMessage[], _max: number, tools: readonly ToolDefinition[] | null = null) => {
    sent.push([...messages]);
    offered.push((tools ?? []).map((t) => (t as { function: { name: string } }).function.name));
    const a = answers.shift() ?? says('PLAN');
    return typeof a === 'function' ? a() : a;
  };
  return { sent, offered, ask: ask as never };
};
const plan = async (m: ReturnType<typeof model>, { live = true, run = async (name: string) => `${name} ran` } = {}) => {
  const waiting: string[] = [];
  const told: string[] = [];
  const ran: string[] = [];
  const events: TurnEvent[] = [];
  const it: Live = { steer: () => waiting.splice(0), steered: STEERED, tell: (t, as) => void told.push(`${as ?? '-'}: ${t}`) };
  const out = savantWithTools([{ role: 'user', content: 'fix the fetcher' }], 100, async (name) => { ran.push(name); return run(name); }, (e) => void events.push(e), false, [], 'text', 'Thinking', live ? it : null, m.ask);
  return { waiting, told, ran, events, out };
};
const READ: C = ['read', { path: 'a' }];
const WRITE: C = ['write', { path: 'b', content: 'x' }];

describe('steering', () => {
  it('goes to whoever is working, and to nobody once the turn is past it', () => {
    const s = createSteering();
    const got: string[] = [];
    assert.equal(s.say('early'), false);
    s.open((t) => { got.push(t); return true; });
    assert.equal(s.say('  not that file  '), true);
    assert.equal(s.say('   '), false);
    s.open(null);
    assert.equal(s.say('late'), false);
    assert.deepEqual(got, ['not that file']);
  });
  it('takes back what he had not heard, and is over once he has gone on', () => {
    const s = createSteering({ stays: true });
    const back: number[] = [];
    let ended = 0;
    s.onUnsay((n) => void back.push(n));
    s.onOver(() => { ended++; });
    s.open((_t, n) => { if (n != null) s.unsay(n); return true; });
    s.leave();
    assert.equal(s.left, true);
    assert.equal(s.say('wait', 2), true);
    assert.deepEqual([s.left, s.over, back], [false, false, [2]]); // there's more to hear again
    s.leave(3);
    assert.deepEqual([s.over, ended, back, s.say('late')], [true, 1, [2, 3], false]);
  });
  it('reaches the thinking after the step it is on, before the next one', async () => {
    const m = model(says('', READ), says('PLAN'));
    const r = await plan(m, { run: async () => { await later(10); r.waiting.push('the other file'); return 'found'; } });
    await r.out;
    assert.equal(m.sent.length, 2);
    assert.deepEqual(m.sent[1].filter((x) => x.content !== KEEP_TELLING).slice(-3).map((x) => x.content), ['found', 'the other file', STEERED]);
  });
  it('said as it was finishing, it carries on instead', async () => {
    const m = model(() => { r.waiting.push('no, the other one'); return says('PLAN ONE'); }, says('PLAN TWO'));
    const r = { waiting: [] as string[] };
    const live: Live = { steer: () => r.waiting.splice(0), steered: STEERED, tell: () => {} };
    const out = await savantWithTools([{ role: 'user', content: 'go' }], 100, async () => '', () => {}, false, [], 'text', 'Thinking', live, m.ask);
    assert.equal(out.text, 'PLAN TWO');
    assert.deepEqual(m.sent[1].slice(1).map((x) => x.content), ['PLAN ONE', 'no, the other one', STEERED]);
  });
  it('a stop said while they work is a no to sending', async () => {
    const turns = [{ who: 'You', text: 'x', plan: 'THE WORK:\n- **Hatmaker** (X, 3 May): hats. Draft: "two it is"' }] as unknown as Turn[];
    let words = 'send it';
    const call = guardSends(async () => 'sent', turns, () => words, { ask: async () => ({ text: 'PASS', passed: ['two it is'] }) });
    const send = { command: 'log twitter dm --userId 1 --text "two it is" --live' };
    assert.equal(await call('bash', send), 'sent');
    words += '\nwait, stop';
    assert.match(await call('bash', send), /hasn't said to send/);
  });
});

describe('saying what it is doing', () => {
  it('is said once, first, and is not a tool of its own', async () => {
    const m = model(says('', READ, ['tell', { text: 'Reading a, to see why.', as: 'Logic' }]), says('PLAN'));
    const r = await plan(m);
    await r.out;
    assert.deepEqual([r.told, r.ran], [['Logic: Reading a, to see why.'], ['read']]);
    assert.equal(r.events.filter((e) => e.type === 'tool').length, 2);
    assert.equal(m.sent[1].filter((x) => x.role === 'tool').length, 2, 'every call has its answer');
  });
  it('words written beside the calls count too, but not a plan', async () => {
    const r = await plan(model(says("I'll read a first.", READ), says("WHAT'S TRUE: this", ['read', { path: 'c' }]), says('PLAN')));
    await r.out;
    assert.deepEqual(r.told, ["-: I'll read a first."]);
  });
  it('comes before any change, which is held until it does', async () => {
    const m = model(says('', WRITE), says('', ['tell', { text: 'Writing b.' }], WRITE), says('PLAN'));
    const r = await plan(m);
    await r.out;
    assert.deepEqual([r.told, r.ran], [['-: Writing b.'], ['write']]);
    assert.ok(m.sent[1].some((x) => x.content === SAY_FIRST));
  });
  it('is asked for again after rounds without a word, and never blocks the work for good', async () => {
    const steps = Array.from({ length: 8 }, (_, i) => says('', ['write', { path: `f${i}`, content: 'x' }]));
    const m = model(...steps, says('PLAN'));
    const r = await plan(m);
    await r.out;
    assert.equal(r.ran.length, 5);
    assert.equal(m.sent.at(-1)!.filter((x) => x.content === KEEP_TELLING).length, 1);
  });
  it('is not offered where nobody could hear it', async () => {
    const m = model(says('PLAN'));
    await (await plan(m, { live: false })).out;
    assert.ok(!m.offered[0].includes('tell'));
  });
  it('a voice says it too: before it changes anything, or it is said for it', async () => {
    const told: string[] = [], silent: string[] = [], ran: string[] = [];
    const voice = (...a: SavantResult[]) => createVoiceAgent({ name: 'Logic', system: 'x', workshop: createWorkshop(async (t) => { ran.push(t); return t; }, () => true), maxTokens: 9, longest: 2000, send: model(...a).ask, onTell: (t) => void told.push(t), onCall: (j, s) => { if (s) silent.push(j.doing); } });
    await voice(says('', WRITE, ['tell', { text: 'Writing b, he asked.' }]), says('{}')).ask('go');
    assert.deepEqual([told, silent, ran], [['Writing b, he asked.'], [], ['write']]);
    await voice(says('', WRITE), says('', WRITE), says('{}')).ask('go');
    assert.deepEqual([silent.length, ran.length], [1, 2]);
    await voice(says('', ['read', { path: 'a', about: 'reading the chat' }]), says('{}')).ask('go');
    assert.equal(silent[1], 'Reading the chat');
  });
});

describe('the open floor, when he speaks', () => {
  const bid = (want: number, line: string): Bid => ({ want, to: '', line });
  it('asks them again, and somebody answers however little it wanted to', async () => {
    const talk: Said[] = [{ who: 'Logic', text: 'It is the kettle.' }];
    let moved = () => {};
    let him = false;
    const out = await openFloor({
      names: ['Logic', 'Drama'], talk: () => [...talk], onMove: (f) => (moved = f),
      ask: async (who, t) => {
        if (!him) { him = true; talk.push({ who: 'matt', text: 'wrong kettle', him: true }); moved(); return null; }
        return t.at(-1)!.him && who === 'Drama' ? bid(1, 'A thousand pardons, sire.') : null;
      },
      say: (who, text) => void talk.push({ who, text }),
    });
    assert.deepEqual(out.lines.map((l) => l.who), ['Drama']);
  });
  it('nobody is asked again just because one says what it is doing', async () => {
    const talk: Said[] = [{ who: 'Logic', text: 'It is the kettle.' }];
    let asked = 0;
    await openFloor({ names: ['Logic', 'Drama'], talk: () => [...talk], ask: async () => { asked++; talk.push({ who: 'Drama', text: 'Looking in the cupboard.', aside: true }); return null; }, say: () => {} });
    assert.equal(asked, 1);
  });
  it('one of them answers him even if they would all rather not', async () => {
    const talk: Said[] = [{ who: 'Logic', text: 'It is the kettle.' }, { who: 'matt', text: 'hello?', him: true }];
    const out = await openFloor({ names: ['Logic', 'Drama'], talk: () => [...talk], ask: async (who, _t, _o, must) => (must ? bid(3, `Here, says ${who}.`) : null), say: (who, text) => void talk.push({ who, text }) });
    assert.deepEqual(out.lines.map((l) => l.who), ['Drama']);
  });
  it('stops where it is once he has gone on to something else', async () => {
    let gone = false, moved = () => {};
    const out = openFloor({ names: ['Logic', 'Drama'], talk: () => [{ who: 'Logic', text: 'It is the kettle.' }], onMove: (f) => (moved = f), over: () => gone, ask: () => new Promise(() => {}), say: () => {} });
    gone = true;
    moved();
    assert.equal((await out).ended, 'he wants a word');
  });
  it('knows whose line he cut in on, and never repeats what he did not hear', () => {
    const s = voiceAsk('Logic', [{ who: 'Drama', text: 'Sire!' }, { who: 'Logic', text: 'Kettle.', unsaid: true }, { who: 'matt', text: 'wait', him: true, over: 'Drama saying "Sire!"' }], false, 0, false);
    assert.match(s, /matt, just now, to all of you, cutting in on Drama saying "Sire!": wait/);
    assert.ok(!s.includes('Kettle.') && s.includes(CUT_IN));
  });
  it('winds up when he is waiting with something new', async () => {
    const talk: Said[] = [{ who: 'Logic', text: 'It is the kettle.' }];
    let hurry = false, k = 0;
    const out = await openFloor({ names: ['Logic', 'Drama'], talk: () => [...talk], hurry: () => hurry, ask: async () => bid(9, `word${'abcdefgh'[k++]}`), say: (who, text) => { talk.push({ who, text }); hurry = true; } });
    assert.deepEqual([out.lines.length, out.ended], [1, 'he wants a word']);
  });
  it('tells them it is him, and what is only somebody at work', () => {
    const s = voiceAsk('Logic', [{ who: 'Drama', text: 'Reading.', aside: true }, { who: 'matt', text: 'no', him: true }], false, 0, false);
    assert.match(s, /Drama, from where it is working: Reading\.\nmatt, just now, to all of you: no/);
    assert.match(s, /himself has just spoken/);
  });
});

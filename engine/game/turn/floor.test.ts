import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LONGEST, MOST, openFloor, type Said } from './floor.ts';
import { aboutHim, addWork, bySpeaker, readBid, voiceAsk, voiceSystem, winner, type Bid, type FloorVoice } from '../../prompt/floor.ts';
import { sectionOf } from '../../prompt/cast.ts';

type Script = (who: string, talk: Said[], off: () => void) => Bid | null | Promise<Bid | null>;
const room = (names: string[], script: Script, start: Said[] = [{ who: 'Logic', text: 'The kettle is evidence.' }]) => {
  const talk = [...start];
  const heard: Record<string, number[]> = {};
  const told: string[] = [];
  const work: string[] = [];
  return {
    talk, heard, told, work,
    run: (now?: () => number) => openFloor({
      names, talk: () => [...talk], now,
      ask: async (who, t, off) => { (heard[who] ??= []).push(t.length); return script(who, t, off); },
      hear: (who, line) => void told.push(`${who} < ${line.text}`),
      say: (who, text) => void talk.push({ who, text }),
      done: (who, w) => void work.push(`${who}: ${w}`),
    }),
  };
};
const bid = (want: number, line: string, work?: string): Bid => ({ want, to: '', line, ...(work ? { work } : {}) });

describe('the open floor', () => {
  it('ends when nobody has anything to add', async () => {
    const out = await room(['Logic', 'Drama'], () => null).run();
    assert.deepEqual([out.lines.length, out.asked, out.ended], [0, 1, 'nobody had more to say']);
  });
  it('lets whoever needs it most speak, any voice, as often as it wants', async () => {
    const lines: Record<string, string[]> = { Drama: ['Sire, treason!', 'I wept over it.'], Logic: ['Steam is not treason.'], Empathy: [] };
    const r = room(['Logic', 'Drama', 'Empathy'], (who) => { const l = lines[who].shift(); return l ? bid(who === 'Drama' ? 9 : 7, l) : null; });
    await r.run();
    assert.deepEqual(r.talk.map((t) => t.who), ['Logic', 'Drama', 'Logic', 'Drama']);
  });
  it('asks again only when something new was said', async () => {
    let n = 0;
    const r = room(['Logic', 'Drama'], () => (n++ < 3 ? bid(8, `Line number ${'abcd'[n]} of it`) : null));
    await r.run();
    assert.deepEqual(r.heard, { Drama: [1, 3], Logic: [2, 4] });
  });
  it('wants a better reason to go on, the longer it has gone on', async () => {
    let n = 0;
    const out = await room(['Logic', 'Drama'], () => bid(6, `word${String.fromCharCode(97 + n++)}`)).run();
    assert.ok(out.lines.length < 5, String(out.lines.length));
  });
  it('passes over a line that says again what was said, and a voice whose call failed', async () => {
    const r = room(['Logic', 'Drama', 'Empathy', 'Shivers'], (who, t) => {
      if (who === 'Shivers') throw new Error('502');
      if (t.length > 1) return null;
      return who === 'Drama' ? bid(10, 'Clearly the kettle is evidence, sire.') : bid(5, 'It was his mother\'s.');
    });
    await r.run();
    assert.deepEqual(r.talk.map((t) => t.who), ['Logic', 'Empathy']);
  });
  it('is stopped if it never stops itself', async () => {
    let n = 0;
    const forever = () => bid(9, `word${String.fromCharCode(97 + n++)}`);
    assert.equal((await room(['Logic', 'Drama'], forever).run()).lines.length, MOST);
    let clock = 0;
    const slow = await room(['Logic', 'Drama'], forever).run(() => (clock += LONGEST / 3));
    assert.equal(slow.ended, 'long enough');
    assert.ok(slow.lines.length < MOST);
  });
  it('talks on while one is off doing something, tells it what was said, and hears it first when it is back', async () => {
    let back: (b: Bid) => void = () => {};
    let drama = 0;
    const r = room(['Logic', 'Drama', 'Empathy'], (who, t, off) => {
      if (who === 'Empathy' && t.length === 1) { off(); return new Promise((ok) => (back = ok)); }
      if (who === 'Drama' && !drama++) { setTimeout(() => back(bid(1, 'He wrote back on Sunday.', '- the message')), 5); return bid(9, 'She has left us, sire!'); }
      return null;
    });
    const out = await r.run();
    assert.deepEqual(r.talk.map((t) => t.who), ['Logic', 'Drama', 'Empathy']);
    assert.deepEqual(r.told, ['Empathy < She has left us, sire!']);
    assert.deepEqual([r.work, out.worked], [['Empathy: - the message'], ['Empathy']]);
  });
  it('is opened by the voices themselves when nothing was written for them', async () => {
    const r = room(['Logic', 'Drama'], (who, t) => (t.length ? null : bid(who === 'Drama' ? 3 : 1, `${who} opens.`)), []);
    await r.run();
    assert.deepEqual(r.talk.map((t) => t.text), ['Drama opens.']);
    assert.match(voiceAsk('Logic', [], true, 0, false), /Nobody has said anything yet/);
  });
  it('lets the one who spoke last go on when everybody else is off', async () => {
    let back: (b: Bid | null) => void = () => {};
    const r = room(['Logic', 'Drama'], (who, t, off) => {
      if (t.length > 1) return null;
      if (who === 'Drama') { off(); return new Promise((ok) => (back = ok)); }
      setTimeout(() => back(null), 5);
      return bid(7, 'And another thing.');
    });
    assert.deepEqual((await r.run()).lines.map((l) => l.who), ['Logic']);
  });
});

const voice: FloorVoice = { name: 'Logic', card: '## LOGIC', manner: ['Obviously.'], own: ['Before.'], others: ['Drama'], before: ['I need money'], message: 'argue about what I should do', plan: '', now: '', tone: 'play', failed: true, mine: '', cases: '', job: '', tools: true };

describe('what a voice is told, and answers', () => {
  it('is itself, on what he said, and hears only what is new', () => {
    const s = voiceSystem(voice);
    for (const x of [/You are Logic/, /what this whole talk is about:\nargue about what I should do/, /failed your check/, /look all you like and change nothing/, /No advice/]) assert.match(s, x);
    assert.match(voiceAsk('Logic', [{ who: 'Logic', text: 'One.' }, { who: 'Drama', text: 'Two.' }], true, 1, false), /THE TALK SO FAR[^\n]*\nLogic \(you\): One\.\nDrama: Two\.\n\nYou have spoken once/);
    assert.match(voiceAsk('Logic', [{ who: 'Drama', text: 'Three.' }], false, 0, false), /^SAID SINCE:\nDrama: Three\./);
  });
  it('fights for what he should do when he wants it fought out', () => {
    const s = voiceSystem({ ...voice, cases: '- Logic: write to Ana\n- Drama: sell the car', mine: 'write to Ana' });
    assert.match(s, /YOURS: write to Ana/);
    assert.doesNotMatch(s, /No advice/);
  });
  it('is given its job, and only then may change things', () => {
    const s = voiceSystem({ ...voice, job: 'write the page' });
    assert.match(s, /YOUR JOB THIS TURN: write the page/);
    assert.doesNotMatch(s, /change nothing/);
  });
  it('comes in with a line, stays out without one', () => {
    assert.deepEqual(readBid('{"want": 8, "to": "Drama", "line": "No."}'), { want: 8, to: 'Drama', line: 'No.' });
    assert.equal(readBid('```json\n{"want": 7, "to": "him", "line": "Fine",}\n```')?.line, 'Fine');
    assert.equal(readBid('{"want": 9}')?.want, 0);
    assert.equal(readBid('{"want": 0, "best": "Drama"}')?.best, 'Drama');
    assert.equal(readBid('{"want": 6, "line": "x", "work": ["one", "- two"]}')?.work, '- one\n- two');
    for (const t of ['nothing to add', '']) assert.equal(readBid(t), null);
  });
  it('reads the cases and jobs by speaker', () => {
    const plan = 'WHO SPEAKS: Logic, Drama\nTHE CASES:\n- Logic: write to Ana\n- Drama (loud): sell the car\n- Empathy: rest\nTHE JOBS: none\nTHE THOUGHT: none';
    assert.deepEqual([...bySpeaker(plan, 'THE CASES', ['Logic', 'Drama'])], [['Logic', 'write to Ana'], ['Drama', 'sell the car']]);
    assert.equal(bySpeaker(plan, 'THE JOBS', ['Logic', 'Drama']).size, 0);
  });
  it('gives the win to the one most of the others gave it to, never to itself', () => {
    const names = ['Logic', 'Drama', 'Empathy'];
    assert.deepEqual(winner(new Map([['Logic', 'Drama'], ['Drama', 'Drama'], ['Empathy', 'Drama']]), names), { who: 'Drama', by: ['Logic', 'Empathy'] });
    assert.equal(winner(new Map([['Logic', 'Drama'], ['Drama', 'Logic']]), names), null);
    assert.equal(winner(new Map([['Drama', 'Drama']]), names), null);
  });
  it('leaves the state of the repo out, unless he brought code up', () => {
    const facts = 'Ana wrote on Sunday. Nothing is committed in DiscoKit: 27 files modified.\nGit status is dirty.';
    assert.equal(aboutHim(facts, 'what should I do'), 'Ana wrote on Sunday.');
    assert.equal(aboutHim(facts, 'commit the code'), facts);
  });
  it('puts what a voice made under the finished work', () => {
    for (const [plan, want] of [
      ["THE ANSWER: yes\nTHE WORK: none\nTHE TASK: x", '- new'],
      ['THE WORK:\n- old\n- older\n\nSTILL OWED: none', '- old\n- older\n- new'],
      ['**THE WORK:** - old\n**THE ANSWER:** yes', '- old\n- new'],
      ['THE ANSWER: yes', '- new'],
    ]) {
      const out = addWork(plan, 'new');
      assert.equal(sectionOf(out, 'THE WORK'), want);
      for (const h of ['THE ANSWER', 'THE TASK', 'STILL OWED']) assert.equal(sectionOf(out, h), sectionOf(plan, h));
    }
  });
});

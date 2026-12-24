// The voices of one turn, once the opening lines are out: each an agent of its own (agents/),
// in one room, on one computer. This builds them from the turn, puts what they go off and do on
// the page and into the turn's timing, and lets them at each other (floor.ts).
import { createVoiceAgent, type VoiceAgent } from '../../agents/voiceAgent.ts';
import { createWorkshop } from '../../agents/workshop.ts';
import { aboutHim, addWork, bySpeaker, lastWord, readBid, voiceAsk, voiceHears, heSays, voiceSystem, winner } from '../../prompt/floor.ts';
import { cardText } from '../../prompt/prefix.ts';
import { sectionOf } from '../../prompt/cast.ts';
import { voicedWork, withGuides } from '../../tools/logWork.ts';
import type { Tone } from '../../prompt/delivery.ts';
import { ATTR_CLASS } from '../../constants/checks.ts';
import { FLOOR_TOKENS, JOB_TOKENS } from '../../constants/context.ts';
import { unbracket, words } from '../../utils/text.ts';
import { openFloor, type FloorResult, type Said } from './floor.ts';
import { ASKS, CRISIS, NEVER_SAY, ORDERS } from '../../constants/patterns.ts';
import { PLAYER } from '../../config/player.ts';
import { randomUUID } from 'node:crypto';
import type { Steering } from './steering.ts';
import { dueTasks, finishTask, jobText, releaseTask } from '../../tasks/index.ts';
import type { Speaker } from './voices.ts';
import type { GameContext } from '../context.ts';
import type { CallTool, Emit, PlanSpeaker, SkillRank, TimingStep, Turn } from '../../types/index.ts';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// How long one ask may take: a word back, or a job done whole.
const ASK = 70_000;
const JOB = 420_000;

export interface RoomInput {
  ctx: GameContext;
  speakers: SkillRank[];
  names: string[]; // with the thought, if one speaks
  speaker: Speaker;
  turns: Turn[]; // the thread before this turn
  about: string; // what he said
  plan: string | null;
  asked: boolean; // he asked for something to be done
  now: string;
  tone: Tone;
  failed: (id: string) => boolean;
  call: CallTool; // the tools, his messages guarded (sends.ts)
  emit: Emit;
  timing: TimingStep[];
  onPlan: (plan: string) => void; // work was added to it
  steering: Steering;
  steered: string[]; // what he has said since the turn began, after the thinking was done
  heard: (text: string) => void; // he said something, and it was taken: kept, and on the page
}

export async function openRoom({ ctx, speakers, names, speaker, turns, about, plan, asked, now, tone, failed, call, emit, timing, onPlan, steering, steered, heard }: RoomInput): Promise<FloorResult> {
  const at = Date.now();
  const { cast, cards, skills } = ctx.init();
  const own = speakers.map((s) => s.name);
  const cases = bySpeaker(plan, 'THE CASES', own);
  const jobs = new Map(asked ? bySpeaker(plan, 'THE JOBS', own) : []);
  // The task list outlives the turn: whatever is due is handed to a voice as its job, and
  // closed with what came of it. Anything not finished goes back on the list for next time.
  const db = ctx.init().db;
  const taskJobs = dueTasks(db, own.filter((n) => !jobs.has(n)));
  for (const [voice, t] of taskJobs) jobs.set(voice, jobText(t));
  const facts = plan ? aboutHim(["WHAT HE'S REALLY ASKING", "WHAT'S TRUE", 'THE WORK', 'THE ANSWER'].map((h) => sectionOf(plan, h)).filter(Boolean).join('\n'), about).slice(0, 6000) : '';
  const before = turns.filter((t) => t.who === 'You').slice(-4).map((t) => t.text.slice(0, 600));
  const used = { in: 0, out: 0 };
  let kept = plan;
  let done = 0;
  const workshop = createWorkshop(call, (who) => jobs.has(who), withGuides);
  const who = (name: string): PlanSpeaker => {
    const s = skills.find((x) => x.name === name)!;
    return { id: s.id, name, cls: ATTR_CLASS[s.attribute] };
  };
  // Everything said, by them and by him, in the order it was; and what each says it's doing.
  const script: Said[] = [...speaker.voices.map((v) => ({ who: v.skill, text: v.text })), ...steered.map((text) => ({ who: PLAYER, text, him: true }))];
  const talk = () => [...script];
  const say = (name: string, text: string): boolean => {
    const n = speaker.voices.length;
    speaker.say({ skill: name, text });
    script.push(...speaker.voices.slice(n).map((v) => ({ who: v.skill, text: v.text })));
    return speaker.voices.length > n;
  };

  const agents = new Map<string, VoiceAgent>();
  const away = new Map<string, () => void>(); // told once it goes to do something
  const gone = new Set<string>(); // off doing something now
  const toDo = new Set(jobs.keys()); // and those whose job isn't done yet, started on or not
  // One that's off is told what's said, once the step it's on is done.
  const tellThoseAway = (words: string, but = '') => {
    for (const n of new Set([...gone, ...toDo])) if (n !== but && agents.get(n)?.hear(words)) reached.set(n, script.length);
  };
  // It says what it's doing. The first time is a line of the talk, heard and answered like any
  // other: off it goes, and why. After that it's a word from where it is, and the talk goes on.
  const spokeUp = new Set<string>();
  const tells = (name: string, text: string) => {
    if (NEVER_SAY.test(text)) return;
    away.get(name)?.();
    if (spokeUp.has(name) || !say(name, text)) script.push({ who: name, text, aside: true });
    spokeUp.add(name);
    tellThoseAway(voiceHears({ who: name, text }), name);
  };
  const agentFor = (name: string): VoiceAgent => {
    const had = agents.get(name);
    if (had) return had;
    const { id } = speakers.find((s) => s.name === name)!;
    const lines = cast.get(id)!;
    const near = lines.score(words(`${about} ${talk().slice(-3).map((t) => t.text).join(' ')}`));
    const job = jobs.get(name) ?? '';
    const made = createVoiceAgent({
      name, workshop, maxTokens: job ? JOB_TOKENS : FLOOR_TOKENS, longest: job ? JOB : ASK,
      system: voiceSystem({
        name, card: cardText(name, cards?.[id]), manner: lines.lines.map((l, i) => ({ text: l.text, s: near[i] })).sort((a, b) => b.s - a.s).slice(0, 24).map((l) => l.text),
        own: turns.filter((t) => t.who === name).slice(-5).map((t) => t.text), others: names.filter((n) => n !== name), before, message: about, plan: facts, now, tone, failed: failed(id),
        mine: cases.get(name) ?? '', cases: [...cases].map(([n, c]) => `- ${n}: ${c}`).join('\n'), job, tools: true,
      }),
      onTell: (text) => {
        emit({ type: 'told', id: randomUUID(), text: unbracket(text), who: who(name), job: true });
        tells(name, text);
      },
      onCall: (j, silent) => {
        away.get(name)?.();
        if (silent && !spokeUp.has(name)) tells(name, `${j.doing}.`); // it didn't say, so it's said for it
        emit({ type: 'tool', stage: 'call', id: j.id, name: j.name, args: j.args, what: j.what, doing: j.doing, who: who(name) });
      },
      onResult: (j, result, ms) => {
        timing.push({ label: `Job: ${j.doing}`, ms, who: who(name), detail: `${j.name}, ${result.length.toLocaleString()} characters back` });
        console.log(`[life] ${name}, ${j.name}: ${j.doing} | ${j.what.slice(0, 100)} -> ${result.length} chars`);
        emit({ type: 'tool', stage: 'result', id: j.id, name: j.name, result: result.slice(0, 1500), size: result.length, who: who(name) });
      },
      onUsage: (u) => { used.in += u.prompt_tokens ?? 0; used.out += u.completion_tokens ?? 0; },
    });
    agents.set(name, made);
    return made;
  };

  const reached = new Map<string, number>(); // how much of the talk each has been given
  const best = new Map<string, string>(); // whose case each says is winning
  // He can say something at any moment. A voice that's working takes it into what it's doing;
  // the rest hear it as part of the talk, which starts again from there. Something new to be
  // done, when nobody is doing anything, is a turn of its own: they finish and he has it.
  let moved = () => {};
  let hurry = false;
  steering.open((text) => {
    if (CRISIS.test(text) || (!toDo.size && (ORDERS.test(text) || ASKS.test(text)))) {
      hurry = true;
      moved();
      return false;
    }
    heard(text);
    script.push({ who: PLAYER, text, him: true });
    tellThoseAway(heSays(text));
    moved();
    return true;
  });
  const floor = await openFloor({
    names: own,
    talk,
    onMove: (f) => { moved = f; },
    hurry: () => hurry,
    ask: async (name, said, off) => {
      const from = reached.get(name) ?? 0;
      reached.set(name, said.length);
      let went = false;
      away.set(name, () => { went = true; gone.add(name); off(); });
      try {
        const bid = readBid(await agentFor(name).ask(voiceAsk(name, said.slice(from), !from, said.filter((t) => t.who === name).length, !from && jobs.has(name))));
        if (bid?.best) best.set(name, bid.best);
        if (bid?.work) bid.work = await voicedWork(bid.work);
        return bid;
      } finally {
        gone.delete(name);
        toDo.delete(name);
        if (went) emit({ type: 'back', who: who(name) });
      }
    },
    hear: (name, line) => { if (agents.get(name)?.hear(voiceHears(line))) reached.set(name, script.length); },
    say: (name, line) => void say(name, line),
    done: (name, work) => {
      done++;
      const task = taskJobs.get(name);
      if (task) { finishTask(db, task.id, work); taskJobs.delete(name); }
      emit({ type: 'work', text: work, who: who(name) });
      if (kept != null) onPlan((kept = addWork(kept, work)));
    },
    onError: (name, e) => console.error(`[life] ${name} couldn't be asked:`, message(e)),
  });
  // They were fighting over what he should do: the one the others gave it to has the last word.
  steering.open(null);
  const won = cases.size > 1 && !hurry ? winner(best, own) : null;
  if (won) {
    try {
      const fresh = talk().slice(reached.get(won.who) ?? 0);
      const bid = readBid(await agentFor(won.who).ask(`${fresh.length ? `${voiceAsk(won.who, fresh, false, 1, false)}\n\n` : ''}${lastWord(won.by)}`));
      if (bid?.line) {
        if (say(won.who, bid.line)) floor.lines.push(script.at(-1)!);
      }
    } catch (e) {
      console.error(`[life] ${won.who} had no last word:`, message(e));
    }
  }
  for (const t of taskJobs.values()) releaseTask(db, t.id);
  const back = floor.lines.map((l) => l.who).join(', ');
  timing.push({ label: 'The open floor: each voice deciding for itself', ms: Date.now() - at, detail: `${back ? `${back} came back in` : 'nobody came back in'}${floor.worked.length ? `; ${floor.worked.join(', ')} went off to do something` : ''}${won ? `; ${won.who} won it, given by ${won.by.join(', ')}` : ''}; asked ${floor.asked} times, until ${floor.ended}; ${used.in.toLocaleString()} tokens in, ${used.out.toLocaleString()} out` });
  console.log(`[life] open floor: ${floor.lines.length} more (${back}), ${floor.worked.length} went off, ${done} came back with work${won ? `, ${won.who} won` : ''}; asked ${floor.asked} times, until ${floor.ended}`);
  return floor;
}

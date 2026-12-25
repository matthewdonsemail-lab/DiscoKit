// The game screen: the thread's lines, your options, and what's on screen around them
// while a turn plays (the deciding block, the check card, the roll, the portrait).
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Reload } from '~/lib/reload';
import type { Media } from '~/lib/mediaPaths';

export type Panel = 'cabinet' | 'character' | 'journal' | 'settings' | null;
export type Cls = 'int' | 'psy' | 'fys' | 'mot' | 'thought' | string;

export type Option = {
  text: string;
  skill?: string;
  id?: string;
  cls?: Cls;
  difficulty?: string;
  target?: number;
  level?: number;
  red?: boolean;
  failedAt?: number; // a white check already failed, at this level
  odds?: { turn: number; why: string; shift: number }[]; // what you did earlier that moves its target
};

// Shut until the skill is higher than it was when the check failed.
export const isShut = (o: Option, level: number) => o.failedAt != null && level <= o.failedAt;

export type Check = { skill: string; id: string; cls: Cls; difficulty: string; target: number; red?: boolean; dice: [number, number]; level?: number; total: number; success: boolean; effect?: string };

export type Line =
  | { key: number; kind: 'voice'; who: string; id?: string; cls: Cls; check: string; text: string; audio?: string | null; greyed?: boolean }
  | { key: number; kind: 'you'; text: string; check?: { skill: string; difficulty: string; target: number; cls: Cls } | null; greyed?: boolean }
  | { key: number; kind: 'thought'; stage: string; name: string; text: string; effects: string[]; greyed?: boolean }
  | { key: number; kind: 'note'; text: string; greyed?: boolean }
  // What the writer looked up before writing the turn (its tool calls), kept in the turn.
  // soFar: what it had done when you spoke up, the rest of it coming under what you said.
  | { key: number; kind: 'context'; calls: ToolCall[]; soFar?: boolean; greyed?: boolean }
  // What the voices went off and did by themselves while the others talked, and what one made.
  | { key: number; kind: 'jobs'; jobs: (ToolCall & { who: PlanWho })[]; greyed?: boolean }
  | { key: number; kind: 'made'; who: PlanWho; text: string; greyed?: boolean }
  // Where the turn's time went, step by step (shown folded at the end of the turn).
  | { key: number; kind: 'timing'; total: number; steps: TimingStep[]; greyed?: boolean }
  // How the turn was thought through before the skills spoke (the plain thinking pass).
  | { key: number; kind: 'remembered'; items: string[]; greyed?: boolean }
  | { key: number; kind: 'plan'; text: string; who?: PlanWho[]; calls?: ToolCall[]; greyed?: boolean };

// One of the notices that float low on the screen (components/game/Notices.tsx).
export type Notice = { key: number; title: string; text: string; kind: 'experience' | 'level' | 'task' };

export type PlanWho = { id: string; name: string; cls: string };

export type TimingStep = { label: string; ms: number; detail?: string; voice?: boolean; page?: boolean; at?: number; who?: { id: string; name: string; cls: string } };

export type ToolCall = { id: string; name: string; args?: Record<string, unknown>; what: string; doing: string; result?: string; size?: number; media?: Media[]; at?: number; ms?: number; said?: { id: string; name: string; cls: string } | true }; // said: not a call but what it said it was doing, and who said it; at: when it began, ms: how long it took

// A line before it has its key (Omit over each kind of line, keeping them apart).
export type NewLine = Line extends infer L ? (L extends Line ? Omit<L, 'key'> : never) : never;

// Stage text, with names in their skill's colour: [{ text }, { text, cls }].
export type Segment = { text: string; cls?: Cls };
export type Face = { id: string; name: string; cls: Cls; score: number; on: boolean; thoughtId?: string; held?: boolean };

// planned: how many of the tools the thinking tree already has. jobs: what the voices are off
// doing, and back: the ones that are done.
export type Think = { faces: Face[]; thoughts: Face[]; tools: ToolCall[]; planned: number; jobs: (ToolCall & { who: PlanWho })[]; back: string[]; spoke?: boolean; phase?: string; lit: boolean; stage: Segment[]; stageKey: number; writing: boolean; voicing: boolean; next: string | null };

export type ContextInfo = { total: number; fixed: number; summary: number; turns: number; turnCount: number; compacted: number; compactAt: number; untilCompaction: number; lastPrompt: number | null };

type GameState = {
  lines: Line[];
  options: Option[];
  loading: boolean; // the first load: skeleton up, lines laid out unseen beneath it
  arrived: boolean; // the first lines have written in
  live: boolean; // you've played this visit: new lines scroll into view
  busy: boolean; // a turn is running
  think: Think | null;
  odds: { option: Option; top: number; left: number } | null;
  roll: { check: Check; key: number; out: boolean; glow: boolean } | null;
  portrait: { id: string; cls: Cls } | null;
  context: ContextInfo | null; // how full the context sent to SubQ is
  keys: boolean; // the keyboard controls (Ctrl+K) are up
  focusSkill: string | null; // the skill your character should open on
  newTask: boolean; // a task gained since the journal was last open
  reload: (Reload & { stage: 'down' | 'back' }) | null; // DiscoKit restarting on its own change, and back
  notices: Notice[]; // floating over the screen, one at a time
  panel: Panel; // a screen open over the game: the Thought Cabinet or your character
  continue: boolean; // CONTINUE is showing under the line just said
  continueWait: { text: string; id: string | null } | null; // what it's waiting on while greyed, or null when ready
  cursor: number | null; // the line picked with the arrow keys (or a click), by its key
  autoAt: number | null; // Auto pace: when CONTINUE's countdown began, or null
};

const initialState: GameState = {
  lines: [],
  options: [],
  loading: true,
  arrived: false,
  live: false,
  busy: false,
  think: null,
  odds: null,
  roll: null,
  context: null,
  portrait: null,
  keys: false,
  focusSkill: null,
  notices: [],
  reload: null,
  newTask: false,
  panel: null,
  continue: false,
  continueWait: null,
  cursor: null,
  autoAt: null,
};

let nextKey = 1;
type Finished = { id: string; result: string; size: number; media?: Media[]; now: number };
const finish = (calls: ToolCall[] | undefined, { id, result, size, media, now }: Finished) => {
  const c = calls?.find((x) => x.id === id);
  if (c) Object.assign(c, { result, size, media, ms: c.at ? now - c.at : undefined });
};
const keyed = <T extends object>(l: T) => ({ ...l, key: nextKey++ });

const gameSlice = createSlice({
  name: 'game',
  initialState,
  reducers: {
    // The saved thread, all at once: everything but the last line already read.
    loaded(state, a: PayloadAction<{ lines: NewLine[]; options: Option[] }>) {
      const lines = a.payload.lines.map((l) => keyed(l) as Line);
      const last = lines.map((l) => l.kind).lastIndexOf('voice');
      lines.forEach((l, i) => (l.greyed = l.kind === 'you' || i < last));
      state.lines = lines;
      state.options = a.payload.options;
    },
    arrived(state) {
      state.loading = false;
      state.arrived = true;
    },
    // A new line; dim: everything before it now reads as already read.
    addLine(state, a: PayloadAction<{ line: NewLine; dim?: boolean }>) {
      if (a.payload.dim) state.lines.forEach((l) => (l.greyed = true));
      state.lines.push(keyed(a.payload.line) as Line);
      if (a.payload.line.kind === 'voice') state.cursor = null; // a new line: back to following along
    },
    // You, while they were at it. What's been done so far goes into the thread above it, so it
    // reads in the order it happened; what's still going, and all that follows, stays under it.
    steered(state, a: PayloadAction<string>) {
      const t = state.think;
      if (t) {
        const done = (c: ToolCall) => c.result != null;
        const calls = t.tools.slice(t.planned);
        if (calls.some(done)) state.lines.push(keyed({ kind: 'context' as const, calls: calls.filter(done), soFar: true }));
        t.tools = [...t.tools.slice(0, t.planned), ...calls.filter((c) => !done(c))];
        if (t.jobs.some(done)) state.lines.push(keyed({ kind: 'jobs' as const, jobs: t.jobs.filter(done) }));
        t.jobs = t.jobs.filter((c) => !done(c));
      }
      state.lines.push(keyed({ kind: 'you' as const, text: a.payload, greyed: true }));
    },
    notify(state, a: PayloadAction<Omit<Notice, 'key'>>) {
      state.notices.push(keyed(a.payload));
      if (a.payload.kind === 'task') state.newTask = true;
    },
    setReload(state, a: PayloadAction<GameState['reload']>) {
      state.reload = a.payload;
    },
    journalSeen(state) {
      state.newTask = false;
    },
    noticed(state, a: PayloadAction<number>) {
      state.notices = state.notices.filter((n) => n.key !== a.payload);
    },
    removeLine(state, a: PayloadAction<number>) {
      state.lines = state.lines.filter((l) => l.key !== a.payload);
    },
    setLineAudio(state, a: PayloadAction<{ key: number; audio: string }>) {
      const l = state.lines.find((x) => x.key === a.payload.key);
      if (l && l.kind === 'voice') l.audio = a.payload.audio;
    },
    // A voice goes off to do something, what it found, and it's done.
    jobStarted(state, a: PayloadAction<ToolCall & { who: PlanWho }>) {
      if (!state.think) return;
      state.think.jobs.push(a.payload);
      state.think.back = state.think.back.filter((id) => id !== a.payload.who.id);
    },
    jobDone(state, a: PayloadAction<Finished>) {
      finish(state.think?.jobs, a.payload);
    },
    jobBack(state, a: PayloadAction<string>) {
      if (state.think && !state.think.back.includes(a.payload)) state.think.back.push(a.payload);
    },
    thinkPlanned(state) {
      if (state.think) state.think.planned = state.think.tools.length;
    },
    dimAll(state) {
      state.lines.forEach((l) => (l.greyed = true));
    },
    setAutoAt(state, a: PayloadAction<number | null>) {
      state.autoAt = a.payload;
    },
    setCursor(state, a: PayloadAction<number | null>) {
      state.cursor = a.payload;
    },
    showContinue(state, a: PayloadAction<{ on: boolean; waiting: { text: string; id: string | null } | null }>) {
      state.continue = a.payload.on;
      if (!a.payload.on) state.autoAt = null;
      state.continueWait = a.payload.on ? a.payload.waiting : null;
    },
    setOptions(state, a: PayloadAction<Option[]>) {
      state.options = a.payload;
    },
    turnStarted(state) {
      state.live = true;
      state.busy = true;
      state.options = [];
      state.odds = null;
      state.roll = null;
      state.think = { faces: [], thoughts: [], tools: [], planned: 0, jobs: [], back: [], lit: false, stage: [{ text: 'The voices stir…' }], stageKey: 0, writing: false, voicing: false, next: null };
    },
    turnEnded(state) {
      state.busy = false;
      state.continue = false;
      // What the voices did stays in the thread, folded.
      if (state.think?.jobs.length) state.lines.push(keyed({ kind: 'jobs' as const, jobs: state.think.jobs }));
      state.think = null;
    },
    thinkFaces(state, a: PayloadAction<Face[]>) {
      if (state.think) state.think.faces = a.payload;
    },
    // Your thoughts, weighed beside the skills; the closest one is lit with them.
    thinkThoughts(state, a: PayloadAction<Face[]>) {
      if (state.think) state.think.thoughts = a.payload;
    },
    thinkLight(state) {
      if (state.think) state.think.lit = true;
    },
    thinkStage(state, a: PayloadAction<Segment[]>) {
      if (!state.think) return;
      state.think.stage = a.payload;
      state.think.stageKey++;
    },
    thinkWriting(state) {
      if (state.think) state.think.writing = true;
    },
    // What the turn is really doing right now, for the quiet line under the status.
    thinkPhase(state, a: PayloadAction<string>) {
      if (state.think) state.think.phase = a.payload;
    },
    // The first line is out: from here the block only says who's about to speak.
    thinkSpoke(state) {
      if (state.think) state.think.spoke = true;
    },
    // The writer reaching for a tool, and what came back.
    thinkToolCall(state, a: PayloadAction<ToolCall>) {
      if (state.think) state.think.tools = [...(state.think.tools ?? []), a.payload];
    },
    thinkToolResult(state, a: PayloadAction<Finished>) {
      finish(state.think?.tools, a.payload);
    },
    thinkVoicing(state, a: PayloadAction<string | null>) {
      if (!state.think) return;
      state.think.voicing = !!a.payload;
      state.think.next = a.payload;
    },
    showOdds(state, a: PayloadAction<GameState['odds']>) {
      state.odds = a.payload;
    },
    showRoll(state, a: PayloadAction<{ check: Check; glow: boolean } | null>) {
      state.roll = a.payload ? { ...a.payload, key: nextKey++, out: false } : null;
    },
    rollOut(state) {
      if (state.roll) state.roll.out = true;
    },
    openPanel(state, a: PayloadAction<Panel>) {
      state.panel = a.payload;
    },
    showKeys(state, a: PayloadAction<boolean>) {
      state.keys = a.payload;
    },
    focusSkill(state, a: PayloadAction<string | null>) {
      state.focusSkill = a.payload;
    },
    setContext(state, a: PayloadAction<ContextInfo | null>) {
      state.context = a.payload;
    },
    setPortrait(state, a: PayloadAction<GameState['portrait']>) {
      state.portrait = a.payload;
    },
  },
});

export const game = gameSlice.actions;
export default gameSlice.reducer;

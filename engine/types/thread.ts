// A thread: the lines said in it, in life.db (threads, turns).
import type { SkillRank, SpeakerClass } from './skills.ts';

export type Difficulty = 'Trivial' | 'Easy' | 'Medium' | 'Challenging' | 'Formidable' | 'Legendary' | 'Heroic';

// A skill check you rolled from an option: 2d6 + your level against a target.
export interface Check {
  skill: string;
  id: string;
  cls?: SpeakerClass;
  difficulty: Difficulty;
  target: number;
  red?: boolean;
  dice: [number, number];
  level: number;
  total: number;
  success: boolean;
  text?: string;
  // What it cost or won, for the page (game/outcomes.ts).
  effect?: string;
  // What you'd done that moved its target (already counted in it).
  odds?: Odd[];
}

// Something you did earlier in the thread that makes a check easier (-1) or harder (+1).
export interface Odd {
  turn: number;
  why: string;
  shift: number;
}

// One of your next options: a plain line, or a check with its skill and difficulty.
export interface Option {
  text: string;
  skill?: string;
  id?: string;
  cls?: SpeakerClass;
  difficulty?: Difficulty;
  target?: number;
  level?: number;
  red?: boolean;
  // A white check already failed, at this level: shut until the skill is higher.
  failedAt?: number;
  // What you've done that moves its target (already counted in it).
  odds?: Odd[];
}

export interface PlanSpeaker {
  id: string;
  name: string;
  cls?: SpeakerClass;
}

export interface TimingStep {
  label: string;
  ms: number;
  detail?: string;
  who?: PlanSpeaker;
  voice?: boolean;
  at?: number; // when it began, ms into the turn
  page?: boolean; // measured by the page: what he waited and heard
}

export interface Timing {
  total: number;
  steps: TimingStep[];
}

// What a turn earned.
export interface Gain {
  xp: number;
  up: number; // levels gained by this turn: a skill point each
}

// A line in the thread: yours ('You'), a skill's, or a thought's.
export interface Turn {
  who: string;
  id?: string | null;
  cls?: SpeakerClass | null;
  check?: Check | string | null;
  text: string;
  at?: string;
  audio?: string | null;
  plan?: string;
  planWho?: PlanSpeaker[];
  timing?: Timing;
}

export interface Thread {
  id: number;
  startedAt: string;
  turns: Turn[];
  options: Option[];
  cabinet: CabinetEntry[];
  summary: string | null;
  summaryUpTo: number;
  // The reference scenes from the game it follows, and the beats hit (prompt/ledger.ts).
  ledger: import('../prompt/ledger.ts').LedgerEntry[];
  // What's settled in it, and what's already been put to him (prompt/settled.ts).
  settled: import('../prompt/settled.ts').Settled | null;
}

export interface CabinetEntry {
  thoughtId: string;
  state: string;
  gainedAt: string;
  turnsLeft: number;
  doneAt: string | null;
  name?: string;
  problem?: string;
  solution?: string;
  effects: { when: string; bonus?: string; label?: string }[];
}

export interface ThreadSummary {
  id: number;
  startedAt: string;
  lastAt: string;
  lines: number;
  title: string;
  last: string;
  open: boolean;
}

// What goes to SubQ each turn, in tokens.
export interface ContextInfo {
  total: number;
  fixed: number;
  summary: number;
  turns: number;
  turnCount: number;
  compacted: number;
  compactAt: number;
  untilCompaction: number;
  lastPrompt: number | null;
}

// A voice's line as the page shows it.
export interface VoiceLine {
  skill: string;
  id: string;
  attribute: string;
  cls: SpeakerClass;
  portrait: string | null;
  check: string;
  text: string;
}

// What the player sends for a turn.
export interface TurnRequest {
  say?: string;
  option?: Option | null;
  opening?: boolean;
  // DiscoKit has restarted itself: the id of its note, whose first line is to be said.
  reload?: string;
}

export interface TurnResult {
  voices: VoiceLine[];
  check: Check | null;
  options: Option[];
  ranking: SkillRank[];
}

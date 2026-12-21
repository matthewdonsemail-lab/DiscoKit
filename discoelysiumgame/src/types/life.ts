// The life game's wire shapes: what /api/session and /api/turn send the page
// (engine/lifeGame.ts writes them), as the page reads them.

// A skill check you rolled from an option: 2d6 + your level against a target.
export interface Check {
  skill: string;
  id: string;
  cls?: string;
  difficulty: string;
  target: number;
  red?: boolean;
  dice: [number, number];
  level: number;
  total: number;
  success: boolean;
  text?: string;
}

// One of your next options: a plain line, or a check with its skill and difficulty.
export interface Option {
  text: string;
  skill?: string;
  id?: string;
  cls?: string;
  difficulty?: string;
  target?: number;
  level?: number;
  red?: boolean;
}

// An option that is a skill check: the card and the roll need all of these.
export type CheckOption = Option & { skill: string; difficulty: string; target: number };

// A line in the thread: yours ('You'), a skill's, or a thought's. Yours carries
// the check you rolled; a skill's carries its passive check as text ("Medium: Success").
export interface Turn {
  who: string;
  id?: string | null;
  cls?: string | null;
  check?: Check | string | null;
  text: string;
  audio?: string | null;
}

export interface Session {
  turns: Turn[];
  options?: Option[];
}

// A voice's line as it streams in.
export interface VoiceLine {
  skill: string;
  id: string;
  attribute?: string;
  cls: string;
  portrait: string | null;
  check: string;
  text: string;
}

// A thought gained or internalized during a turn.
export interface ThoughtNote {
  id: string;
  name: string;
  text?: string;
  effects?: string[];
}

export interface Speaker {
  id: string;
  name: string;
  cls?: string;
}

export interface Ranked extends Speaker {
  score: number;
}

// What the player sends for a turn.
export interface TurnRequest {
  say?: string;
  option?: Option;
}

// One line of /api/turn's stream. The server sends other kinds too (tool, plan,
// timing, context…); the page ignores those.
export type TurnEvent =
  | { type: 'error'; error: string }
  | { type: 'thinking'; stage: 'ranked'; ranking: Ranked[]; speakers: Speaker[] }
  | { type: 'thinking'; stage: 'remembered'; count: number }
  | { type: 'thinking'; stage: 'writing' }
  | { type: 'thinking'; stage: 'waiting' | 'compacting' | 'planning' }
  | { type: 'check'; check: Check }
  | { type: 'voice'; voice: VoiceLine }
  | { type: 'audio'; index: number; url: string | null }
  | { type: 'thought'; stage: string; thought: ThoughtNote }
  | { type: 'options'; options?: Option[] };

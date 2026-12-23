// The Thought Cabinet: the game's thoughts (discoelysiumgame/data/thoughts.json), the ones
// you hold (life.db's cabinet table) and the ones your messages turned up.

export interface ThoughtEffect {
  when: 'research' | 'completion';
  bonus?: string;
  label?: string;
}

// A line of the talk that leads to a thought in the game, with its audio clip if there is one.
export interface ThoughtLine {
  who: string;
  text: string;
  clip?: string | null;
}

export interface Thought {
  id: string;
  name: string;
  problem: string;
  solution?: string;
  effects: ThoughtEffect[];
  lines?: ThoughtLine[];
}

// Gained: it's come to you and waits, doing nothing, until you give it a slot.
export type CabinetState = 'gained' | 'internalizing' | 'internalized';

// A thought in his own terms (prompt/ownThoughts.ts): what it says, written from what he's said.
export interface OwnThought {
  idea: string; // the writer's notes, built up turn by turn; never shown
  problem: string; // '' until it's written
  solution: string;
  from: string[]; // things he said that it's made of, word for word
  upTo: number; // the last thing he said (turns.id) that's gone into it
}

export interface CabinetRow {
  thoughtId: string;
  state: CabinetState;
  gainedAt: string;
  turnsLeft: number;
  doneAt: string | null;
  own: OwnThought | null;
}

// What scripts/pairThoughts.py found for each thought in your messages.
export interface DiscoveredEvidence {
  situation?: string;
  confidence?: number;
  score?: number;
  thought?: string;
  text: string;
  at?: string;
}

export interface DiscoveredThought {
  discovered: boolean;
  pairs: number;
  strength: number;
  situations: string[];
  evidence: DiscoveredEvidence[];
}

export interface Discovered {
  at: string;
  method: string;
  thoughts: Record<string, DiscoveredThought>;
}

// A thought weighed against what was said.
export interface ThoughtRank {
  t: Thought;
  id: string;
  name: string;
  score: number;
  held: boolean;
  evidence: DiscoveredEvidence[];
  recent: number;
  weight: number;
}

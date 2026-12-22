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

export interface CabinetRow {
  thoughtId: string;
  state: CabinetState;
  gainedAt: string;
  turnsLeft: number;
  doneAt: string | null;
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

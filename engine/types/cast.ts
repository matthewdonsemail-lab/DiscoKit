// The cast: each skill's lines in the game (data/disco-api/disco.db), scored by bm25.
import type { Skill } from './skills.ts';

export interface CastLine {
  text: string;
  conversation: string;
  clip: string | null;
}

export interface CastEntry {
  skill: Skill;
  lines: CastLine[];
  score: (query: string[]) => number[];
  // Its most distinctive words: frequent in its lines, rare in the others'.
  distinct: string[];
}

export type Cast = Map<string, CastEntry>;

// Finds the game's audio clip for a line, if it has one (voice/).
export type ClipFor = (text: string, who: string) => string | null;

// A reference recording for cloning a voice: a clip and what's said in it.
export interface VoiceRef {
  clip: string;
  text: string;
}

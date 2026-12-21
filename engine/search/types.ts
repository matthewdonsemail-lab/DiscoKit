// log-cli's search results, and the trimmed hit the page shows.

export interface LogChunk {
  at?: string;
  platform: string;
  with?: string[];
  place?: { kind?: string };
  text: string;
}

export interface LogSearchResult {
  ms?: number;
  hits: { score: number; chunk: LogChunk }[];
}

export interface Hit {
  score: number;
  at?: string;
  platform: string;
  with?: string[];
  place?: string;
  lines: { who: string; text: string }[];
}

// A skill as the wiki has it (discoelysiumgame/skills/index.json), for searching with its words.
export interface SearchableSkill {
  id: string;
  tagline: string;
  coolFor: string;
}

// What the skills and voices pages read from the server (engine/).
import type { AttributeName } from './skills.ts';

// A conversation in log.db that matched a search.
export interface Hit {
  at?: string;
  platform?: string;
  place?: string;
  with?: string[];
  lines: { who?: string; text: string }[];
}

// /api/skill/:id and /api/search.
export interface SearchResult {
  error?: string;
  query?: string;
  skill?: unknown;
  hits: Hit[];
}

export interface SkillStat {
  level: number;
  share: number;
  lift: number;
  evidence: { text: string; at: string; platform: string }[];
}

export interface CabinetThought {
  name: string;
  state: string;
  turnsLeft: number;
  problem?: string;
  solution?: string;
  effects: { when: string; bonus?: string }[];
}

// /api/stats: your levels, from how you talk (engine/stats).
export interface Stats {
  messages: number;
  levels?: Record<string, number>;
  skills?: Record<string, SkillStat>;
  attributes?: Partial<Record<AttributeName, number>>;
  cabinet?: CabinetThought[];
}

// /api/voices: 1–3 skills answering one message.
export interface VoicesResponse {
  error?: string;
  voices: { id: string; skill: string; attribute: string; portrait: string; check: string; text: string }[];
  ranking: { name: string }[];
}

// The 24 skills, as discoelysiumgame/skills/index.json and data/skillCards.json have them.

import type { Sheet } from '../game/sheet.ts';

export type Attribute = 'Intellect' | 'Psyche' | 'Physique' | 'Motorics';
// The page's colour class for each attribute (and 'thought' for the Thought Cabinet).
export type AttrClass = 'int' | 'psy' | 'fys' | 'mot';
export type SpeakerClass = AttrClass | 'thought';

export interface Skill {
  id: string;
  name: string;
  attribute: Attribute;
  tagline: string;
  coolFor: string;
  description: string;
  portrait: string;
  source?: string;
}

// Who a skill is (scripts/buildSkillCards.ts writes these to data/skillCards.json).
export interface SkillCard {
  name: string;
  attribute: Attribute;
  ability: string;
  triggers?: string[];
  personality: string;
  flaw: string;
  high: string;
  low: string;
  success: string;
  failure: string;
  speech?: string[];
  examples?: string[];
}

export type SkillCards = Record<string, SkillCard>;

// A skill ranked for what was said, 0..1.
export interface SkillRank {
  id: string;
  name: string;
  words: number;
  score: number;
}

// Your stats from log.db (stats/), per skill and attribute.
export interface SkillStat {
  name: string;
  attribute: Attribute;
  level: number;
  z: number;
  share: number;
  evidence: { text: string; at: string; platform: string }[];
}

export interface Stats {
  at: string;
  messages: number;
  skills: Record<string, SkillStat>;
  attributes?: Record<string, number>;
}

// Your character sheet as saved (game/sheet.ts), and the skills raised since your last turn,
// from what level: the next lines let it be heard.
export interface Character extends Sheet {
  at?: string;
  raised?: Record<string, number>;
}

// How much you want each skill and thought to speak: 1 as it comes, 0 never, up to 3.
export interface Weights {
  skills: Record<string, number>;
  thoughts: Record<string, number>;
}

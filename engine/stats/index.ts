// Your skill levels, read from your messages (compute.ts). Written to data/stats.json;
// recomputed when that's older than a day.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { computeStats } from './compute.ts';
import type { Skill, Stats } from '../types/index.ts';

export { computeStats } from './compute.ts';
export { skillAround, type SkillAround } from './around.ts';
export { THEMES } from './themes.ts';

const DAY = 24 * 3600e3;

// The stats, recomputed when missing or older than a day.
export function loadStats(logDb: string, skills: Skill[], out: string): Stats | null {
  if (existsSync(out) && Date.now() - statSync(out).mtimeMs < DAY) return JSON.parse(readFileSync(out, 'utf8')) as Stats;
  if (!existsSync(logDb)) return null;
  return computeStats(logDb, skills, out);
}

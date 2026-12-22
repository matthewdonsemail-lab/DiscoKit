// Skill checks: the one you roll from an option, and the skills' passive checks each turn.
import { DIFFICULTY } from '../constants/checks.ts';
import { clamp, d6 } from '../utils/random.ts';
import type { Check, Difficulty, Option, SkillRank } from '../types/index.ts';

export interface Passive {
  success: boolean;
  label: string;
}

// A real roll: 2d6 + your level in the skill against the target. Double six always passes,
// double one always fails.
export function rollCheck(option: Option & { skill: string }, level: number): Check {
  const d1 = d6(), d2 = d6();
  const total = d1 + d2 + level;
  const target = option.target as number;
  const success = d1 + d2 === 12 || (d1 + d2 !== 2 && total >= target);
  return { skill: option.skill, id: option.id as string, cls: option.cls, difficulty: option.difficulty as Difficulty, target, red: option.red, dice: [d1, d2], level, total, success, ...(option.odds?.length ? { odds: option.odds } : {}) };
}

// Passive checks, as the game rolls them (2d6 + level against a difficulty) with three rules
// so they help rather than wreck:
// - the difficulty stays between Easy and Challenging: stakes change the tone, not how
//   often the skills fail (serious questions were getting the most broken answers);
// - the first speaker never fails when he asks something directly: someone answers;
// - at most one failure a turn, and never the lead.
export function passiveChecks(speakers: SkillRank[], check: Check | null, stakes: number, levelOf: (id: string) => number): Map<string, Passive> {
  let failures = 0;
  return new Map(
    speakers.map((sp, k): [string, Passive] => {
      if (check && sp.id === check.id) return [sp.id, { success: check.success, label: `${check.difficulty}: ${check.success ? 'Success' : 'Failure'}` }];
      const base = 8 + Math.round(stakes * 2 + (Math.random() - 0.5) * 2); // 7 to 11
      const target = clamp(base + Math.min(2, Math.floor((levelOf(sp.id) - 1) / 3)), 7, 12);
      const diff = [...DIFFICULTY].reverse().find(([, t]) => target >= t)?.[0] ?? 'Easy';
      const d1 = d6(), d2 = d6();
      let success = d1 + d2 === 12 || (d1 + d2 !== 2 && d1 + d2 + levelOf(sp.id) >= target);
      if (!success && (k === 0 || failures >= 1)) success = true; // the lead answers; one misfire a turn at most
      if (!success) failures++;
      return [sp.id, { success, label: `${diff}: ${success ? 'Success' : 'Failure'}` }];
    }),
  );
}

// The hardest difficulty a level passes passively (level + 6 against the target).
export const passiveLabel = (level: number): Difficulty => [...DIFFICULTY].reverse().find(([, target]) => level + 6 >= target)?.[0] ?? 'Trivial';

// An option's difficulty by name, Medium if it names none we know.
export const difficultyOf = (name: unknown): [Difficulty, number] => DIFFICULTY.find(([d]) => d.toLowerCase() === String(name ?? '').toLowerCase()) ?? DIFFICULTY[2];

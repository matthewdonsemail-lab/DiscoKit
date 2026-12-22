// What a check leaves behind, as the game has it. A failed white check stays shut until
// that skill is higher than it was; a red one never comes back. A failure costs a point of
// morale (Intellect, Psyche) or health (Physique, Motorics), a success wins one back.
// All of it is worked out from the rolls saved with the lines, so there's nothing else to
// store. Pure: on a computer and in a browser.
import { EXPERIENCE } from './sheet.ts';
import { DIFFICULTY } from '../constants/checks.ts';
import type { Check, Difficulty, Option, Turn } from '../types/index.ts';

// A failed white check is offered again for this many of your turns; then the moment's gone.
const RETRY_TURNS = 8;
const RETRIES_SHOWN = 2;

const same = (a: { id?: string | null; text: string }, b: { id?: string | null; text: string }) => a.id === b.id && a.text.trim().toLowerCase() === b.text.trim().toLowerCase();

type Rolled = { text: string; check: Check };
const rolledIn = (turns: Turn[]): Rolled[] => turns.flatMap((t) => (t.who === 'You' && t.check && typeof t.check === 'object' ? [{ text: t.text, check: t.check }] : []));
const lastRoll = (rolled: Rolled[], o: { id?: string | null; text: string }) => rolled.filter((r) => same({ id: r.check.id, text: r.text }, o)).at(-1);

// Why this check can't be rolled now, or null if it can. (Rolls from before levels were
// saved with them never lock anything.)
export function shutWhy(turns: Turn[], option: Option, level: number): string | null {
  const last = lastRoll(rolledIn(turns), { id: option.id, text: option.text });
  if (!last || last.check.success || last.check.level == null) return null;
  if (last.check.red) return 'That was a red check: you only got one try.';
  return level > last.check.level ? null : `Locked: raise ${last.check.skill} above ${last.check.level} to try again.`;
}

// The options on screen: the new ones, without any check already rolled in this thread, then
// the white checks lately failed, to try again (failedAt: the level they need to beat).
export function withRetries(fresh: Option[], turns: Turn[]): Option[] {
  const rolled = rolledIn(turns);
  const lately = rolledIn(turns.filter((t) => t.who === 'You').slice(-RETRY_TURNS));
  const retries = lately
    .filter((r, i) => !r.check.success && !r.check.red && r.check.level != null && lately.findLastIndex((x) => same({ id: x.check.id, text: x.text }, { id: r.check.id, text: r.text })) === i)
    .slice(-RETRIES_SHOWN)
    .map(({ text, check: c }): Option => ({ text, skill: c.skill, id: c.id, cls: c.cls, difficulty: c.difficulty, target: c.target, level: c.level, red: false, failedAt: c.level, ...(c.odds?.length ? { odds: c.odds } : {}) }));
  return [...fresh.filter((o) => !o.skill || !lastRoll(rolled, { id: o.id, text: o.text })), ...retries];
}

export interface Bar { now: number; max: number }
export interface Condition { health: Bar; morale: Bar }

// Which one a check is rolled with: the body's or the mind's.
export const poolOf = (c: Pick<Check, 'cls'>): keyof Condition => (c.cls === 'fys' || c.cls === 'mot' ? 'health' : 'morale');

// Health and morale after these rolls, oldest first: as deep as Endurance and Volition. One
// that runs out is steadied, and is full again by the next roll.
export function conditionAfter(checks: Check[], endurance: number, volition: number): Condition {
  const max = { health: endurance, morale: volition };
  const lost = { health: 0, morale: 0 };
  for (const c of checks) {
    const p = poolOf(c);
    if (lost[p] >= max[p]) lost[p] = 0;
    lost[p] = Math.max(0, lost[p] + (c.success ? -1 : 1));
  }
  const bar = (p: keyof Condition): Bar => ({ now: Math.max(0, max[p] - lost[p]), max: max[p] });
  return { health: bar('health'), morale: bar('morale') };
}

// What a roll just did, in a few words for the page.
export function effectOf(check: Check, before: Condition, after: Condition): string {
  const p = poolOf(check);
  const name = p === 'health' ? 'Health' : 'Morale';
  const left = `${after[p].now} of ${after[p].max}`;
  if (!check.success) return after[p].now ? `−1 ${name} · ${left} left` : `${name} gone`;
  return `+${EXPERIENCE.passed} experience${after[p].now > before[p].now ? ` · +1 ${name}` : ''}`;
}

// The chance of a check, in percent: 2d6 + level against the target.
export function oddsOf(target: number, level: number): number {
  let hit = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === 12 || (a + b !== 2 && a + b + level >= target)) hit++;
  return Math.round((hit / 36) * 100);
}
// The difficulty that's a real gamble at a level: the easiest one he passes 60% of the time or less.
export const gambleAt = (level: number): Difficulty => (DIFFICULTY.find(([, t]) => oddsOf(t, level) <= 60) ?? DIFFICULTY.at(-1)!)[0];

// How a skill has done, from its lines and the checks you've rolled with it.
export interface SkillRecord {
  lines: number;
  passed: number; // its passive checks
  failed: number;
  rolled: { text: string; success: boolean; difficulty: string; target: number }[]; // yours, newest first
  said: { text: string; at: string | null }[]; // its latest lines, newest first
}
export function skillRecord(turns: Turn[], id: string): SkillRecord {
  const own = turns.filter((t) => t.id === id && t.who !== 'You');
  const passive = (end: string) => own.filter((t) => typeof t.check === 'string' && t.check.endsWith(end)).length;
  return {
    lines: own.length,
    passed: passive(': Success'),
    failed: passive(': Failure'),
    rolled: rolledIn(turns).filter((r) => r.check.id === id).reverse().slice(0, 4).map(({ text, check: c }) => ({ text, success: c.success, difficulty: c.difficulty, target: c.target })),
    said: own.slice(-3).reverse().map((t) => ({ text: t.text, at: t.at ?? null })),
  };
}

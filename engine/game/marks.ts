// What he has done in this thread, and what comes of it later. In the game nearly every check
// is easier or harder for something you did before, and says so ("Wanted to get away from
// you", +1); and small things you said come back when you've forgotten them. Both are taken
// from the turns themselves, so nothing can be claimed that he didn't do. Pure: on a computer
// and in a browser.
import { DIFFICULTY } from '../constants/checks.ts';
import { clamp } from '../utils/random.ts';
import type { Difficulty, Odd, Turn } from '../types/index.ts';

export interface Mark { turn: number; text: string }

// Each thing he said or did, by its turn (his first is 1).
export const marksOf = (turns: Turn[]): Mark[] =>
  turns.filter((t) => t.who === 'You').map((t, i) => {
    const c = t.check && typeof t.check === 'object' ? ` (${t.check.skill} check, ${t.check.success ? 'passed' : 'failed'})` : '';
    return { turn: i + 1, text: `${t.text.replace(/\s+/g, ' ').trim().slice(0, 110)}${c}` };
  });

const MARKS_SHOWN = 14;
export function marksForPrompt(marks: Mark[]): string {
  if (!marks.length) return '';
  return `WHAT HE HAS DONE HERE, by turn:\n${marks.slice(-MARKS_SHOWN).map((m) => `${m.turn}: ${m.text}`).join('\n')}\nAs in the game, a check is easier or harder for what he did before. When one or two of these honestly bear on a check you offer, give it "odds":[{"turn":<its number>,"why":"<2 to 5 words, dry and exact, like the game's: Said it out loud / Never answered her / Knows the price>","helps":true}]. "helps":false when it makes it harder. Most help. None is fine; never stretch.`;
}

// The reply's odds, kept only if they point at something he did: one point each, three at most.
export function oddsFrom(raw: unknown, marks: Mark[]): Odd[] {
  if (!Array.isArray(raw)) return [];
  const used = new Set<number>();
  const out: Odd[] = [];
  for (const o of raw as { turn?: unknown; why?: unknown; helps?: unknown }[]) {
    const turn = Number(o?.turn);
    const why = String(o?.why ?? '').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
    if (!why || why.length > 48 || used.has(turn) || !marks.some((m) => m.turn === turn)) continue;
    used.add(turn);
    out.push({ turn, why, shift: o.helps === false ? 1 : -1 });
    if (out.length === 3) break;
  }
  return out;
}

// A check's difficulty once they count.
export function withOdds([difficulty, target]: [Difficulty, number], odds: Odd[]): [Difficulty, number] {
  if (!odds.length) return [difficulty, target];
  const now = clamp(target + odds.reduce((n, o) => n + o.shift, 0), DIFFICULTY[0]![1], DIFFICULTY.at(-1)![1]);
  return [[...DIFFICULTY].reverse().find(([, t]) => now >= t)![0], now];
}

// Every fourth turn, one thing from well before comes back, if there is one.
const LONG_AGO = 5;
export function callback(marks: Mark[], turnNo: number): Mark | null {
  const old = marks.filter((m) => m.turn <= turnNo - LONG_AGO && m.text.length > 12);
  return turnNo % 4 === 3 && old.length ? old[(turnNo * 7) % old.length]! : null;
}
export const callbackForPlan = (m: Mark | null): string =>
  m ? `SOMETHING FROM EARLIER can come back this turn (turn ${m.turn}, he said: "${m.text}"). The game does this all the time: a small thing you said long ago is remembered by the wrong voice, at the wrong moment, as if it settled the matter. This is the one exception to not raising earlier topics: a passing line or one of his options, never the subject, never as advice. Skip it if it hurt, or if he asked to drop it.` : '';

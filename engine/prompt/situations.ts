// Matching a turn to the game by what is happening in it (constants/situations.ts). Two steps:
// the local model offers the closest few, and the thinking pass, which knows his life and the
// thread, says which one this really is. That costs no extra call. Pure: on a computer and in
// a browser.
import { FAILED, SITUATIONS, type Situation } from '../constants/situations.ts';
import type { Scene, SceneLine } from './scenes.ts';

export type Bits = Record<string, string[]>;

// Every way of saying every situation, for the matching index.
export const situationLines: { id: string; text: string }[] = SITUATIONS.flatMap((s) => s.life.map((text) => ({ id: s.id, text })));

// The closest situations from each line's score, best first.
export function closest(scores: ArrayLike<number>, n = 3): Situation[] {
  const best = new Map<string, number>();
  situationLines.forEach((l, i) => best.set(l.id, Math.max(best.get(l.id) ?? -1, scores[i] ?? -1)));
  return [...SITUATIONS].sort((a, b) => best.get(b.id)! - best.get(a.id)!).slice(0, n);
}

const shown = (b: string[]) => b.map((x) => `---\n${x}`).join('\n');

// What the thinking pass is told: the closest few with the game's own lines, then every other.
export function situationsForPlan(near: Situation[], bits: Bits): string {
  const rest = SITUATIONS.filter((s) => !near.includes(s));
  return `THE GAME'S SITUATIONS. Under THE SITUATION, name the one that is happening to him now: match what is going on, not the words he used, and look past the closest ones if another is truer. "none" if nothing fits. Then plan THE EXCHANGE so it does with his moment what the game does with that one.
${near.length ? `The closest, by a rough match:\n${near.map((s) => `${s.name}. ${s.plays}\n${shown((bits[s.id] ?? []).slice(0, 1))}`).join('\n')}\n---\nThe others:\n` : ''}${rest.map((s) => `- ${s.name}: ${s.plays}`).join('\n')}`;
}

// The one the plan named. Not told, it's the closest; told "none", it's none.
export function situationIn(plan: string | null, near: Situation[]): Situation | null {
  // Read here and not with sectionOf: a name in capitals on its own line looks like a heading.
  const said = (/THE SITUATION\b[\s:*#]*([\s\S]*?)(?=\n[\s#*]*THE TONE\b|$)/.exec(plan ?? '')?.[1] ?? '').slice(0, 500).toLowerCase().replace(/’/g, "'");
  if (!said) return near[0] ?? null;
  if (/^none\b/.test(said)) return null;
  const at = SITUATIONS.map((s) => ({ s, i: said.indexOf(s.name.toLowerCase()) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i);
  return at[0]?.s ?? null;
}

// How the writer plays it.
export function situationForWriter(s: Situation | null, bits: Bits): string {
  if (!s) return '';
  return `WHAT KIND OF MOMENT THIS IS: ${s.name}. In the game: ${s.plays}\n${bits[s.id]?.length ? `Its own lines (YOU is the player):\n${shown(bits[s.id]!)}\n---\n` : ''}Do that with what is really happening to him. The mechanism is borrowed; the people, things and words are his.`;
}

export const failureForWriter = (bits: Bits): string =>
  `HE FAILED THE CHECK, and in this game that is the best thing that can happen to a scene. He does the thing anyway, and it goes wrong in a particular, memorable way that somebody has to react to. It opens something a success would not have: a new thing he can say, a new embarrassment, a new ally. Never just "it didn't work".${bits[FAILED.id]?.length ? `\nThe game doing it:\n${shown(bits[FAILED.id]!)}\n---` : ''}`;

// The situation's scenes for the writer, whole conversations, as if they had been matched.
export async function situationScenes(s: Situation | null, bits: Bits, skills: string[], get: (conv: number) => string | null | Promise<string | null>): Promise<Scene[]> {
  if (!s) return [];
  const names = new Map(skills.map((n) => [n.toUpperCase(), n]));
  const out: Scene[] = [];
  for (const [i, [conv]] of s.from.entries()) {
    if (out.some((x) => x.conv === conv)) continue;
    const title = /^CONVERSATION \d+: (.*)$/m.exec((await get(conv)) ?? '')?.[1]?.trim();
    if (!title) continue;
    const lines = (bits[s.id]?.[i] ?? '').split('\n').filter(Boolean).map((l): SceneLine => {
      const [, who = '', text = ''] = /^([^:]+): (.*)$/.exec(l) ?? [];
      const skill = names.get(who.replace(/ \(.*\)$/, ''));
      return { who: who === 'YOU' ? 'You' : (skill ?? who), role: who === 'YOU' ? 'you' : skill ? 'skill' : 'other', text };
    });
    out.push({ conv, title, situation: s.plays, lines });
  }
  return out;
}

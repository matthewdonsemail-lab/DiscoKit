// The last thing the writer reads: how this turn is played. Its shape, with the game doing the
// same thing, how the game's lines measure up, and the habits this thread has fallen into,
// counted from its own lines. Last, because what's nearest the writing counts most. Pure: on a
// computer and in a browser.
import { PLAYER } from '../config/player.ts';
import type { Shape } from '../constants/shapes.ts';
import { sectionOf } from './cast.ts';

export type Tone = 'play' | 'quiet';

// The plan says which it is; without a plan that says, the stakes do.
export function toneOf(plan: string | null, stakes: number): Tone {
  const said = plan ? sectionOf(plan, 'THE TONE').toLowerCase().match(/\b(play|quiet)\b/)?.[1] : null;
  return said ? (said as Tone) : stakes > 0.6 ? 'quiet' : 'play';
}

// What the thinking pass is told: the two shapes this turn could take.
export const shapesForPlan = (play: Shape, quiet: Shape): string =>
  `THE SHAPE OF THIS TURN, dealt for it so no two turns run alike. Under THE TONE choose one, then plan THE EXCHANGE to that shape and that many lines:\n- play (${play.lines} lines): ${play.how}\n- quiet (${quiet.lines} lines): ${quiet.how}`;

const wordsIn = (t: string): number => t.replace(/\[[^\]]*\]/g, ' ').split(/\s+/).filter((w) => /\w/.test(w)).length;
const JOINER = /^(And|So|Then|But|Though|Except|Which|Careful|Meanwhile|Contradicts|Agrees)\b/;

// The habits in a thread's recent lines, each with how the game does it (measured over the
// 14,048 lines its skills speak: research/engine/prompt/comedy.md). Only the ones out by a lot.
export function habits(lines: string[]): string[] {
  if (lines.length < 6) return [];
  const share = (f: (t: string) => boolean) => lines.filter(f).length / lines.length;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  // Length goes by the last few turns: older ones may have been written to other rules.
  const lengths = lines.slice(-12).map(wordsIn).sort((a, b) => a - b);
  const mid = lengths[Math.floor(lengths.length / 2)]!;
  const joined = share((t) => JOINER.test(t.replace(/^\s*(\[[^\]]*\]\s*)+/, '')));
  const numbers = share((t) => /\d/.test(t));
  const verdicts = share((t) => /\b(that's|that is|it's) (the|a|an|what)\b/i.test(t));
  const out: string[] = [];
  if (mid > 32) out.push(`Lines are too long: ${mid} words is typical here. Aim for 15 to 25.`);
  if (mid < 13) out.push(`Lines are clipped: ${mid} words is typical here. They read like captions. Let the voices talk.`);
  if (joined > 0.12) out.push(`${pct(joined)} open by picking up the last line ("And", "So", "Then", "Except", "Which", "Contradicts"); 3% do in the game. Start in the middle: a noun, a name, a question, a shout.`);
  if (numbers > 0.12) out.push(`${pct(numbers)} have figures or dates in them; 3% do in the game. It reads like a report.`);
  if (verdicts > 0.1) out.push(`${pct(verdicts)} hand down a verdict ("That's the...", "It's a..."); 3% do in the game. Leave it unsaid.`);
  if (share((t) => /\*[^*]+\*/.test(t)) < 0.08) out.push("Hardly anyone stresses a *word*; a quarter of the game's lines do, usually the wrong word.");
  if (share((t) => /[?!]/.test(t)) < 0.15) out.push("Hardly anyone asks or shouts anything; a quarter of the game's lines do.");
  return out;
}

export interface DeliveryInput {
  tone: Tone;
  shape: Shape;
  // The game's exchanges of this shape (cast/bits.ts), or none.
  bits: string[];
  // This thread's recent lines, to count its habits.
  spoke: string[];
  // He asked something, or asked for something to be looked up.
  direct: boolean;
  voices: number;
  // The believers in this turn (prompt/politics.ts), or ''.
  politics?: string;
  // What kind of moment this is in the game (prompt/situations.ts), a failed check, or ''.
  situation?: string;
  // His clock (prompt/now.ts).
  now?: string;
  // What his choice does, and his next ones (prompt/choices.ts).
  choices?: string;
  replies?: string;
}

export function delivery({ tone, shape, bits, spoke, direct, voices, politics = '', situation = '', now = '', choices = '', replies = '' }: DeliveryInput): string {
  const found = habits(spoke);
  return [
    `HOW TO PLAY THIS TURN. This outranks everything above it on length, rhythm and tone.\nShape: ${shape.how} ${shape.lines} ${shape.lines === '1' ? 'line' : 'lines'}.`,
    bits.length ? `The game doing exactly this (YOU is the player). Take the mechanism: who wants what, how they cut across each other, where it turns. None of its words, people or things:\n${bits.map((b) => `---\n${b}`).join('\n')}\n---` : '',
    choices,
    situation,
    politics,
    voices > 1
      ? `Lengths: the whole scene runs ${tone === 'play' ? '130 to 220' : '90 to 150'} words. Most lines are 15 to 30 words, two or three sentences, so a voice gets to have a thought, follow it and be itself. One, when it has a real thought to follow, runs as long as that takes, up to 90. One or two are a few words, and land because the others weren't. Never a row of clipped one-liners. Longer means more of that voice, what it wants, notices and gets wrong; it never means explaining, repeating or listing facts.`
      : 'Keep it short.',
    tone === 'play'
      ? `It's a comedy scene, and nobody in it knows that. Each voice wants something out of this moment, for itself, and says so. The comedy is in how seriously they take it and in what is true about ${PLAYER}'s situation, never in cleverness: no puns, no wisecracks, no aphorisms, no commenting on the joke. The joke is on the voices, not on him.`
      : 'It matters to him. Plain and quiet, but not clipped: they stay with him and finish the thought, warm before they are clever. What he has said he hasn\'t got (food, money, company) stays true, so nobody tells him to go and buy it. No comedy at his expense, no poetry either, and nobody gives a lecture.',
    direct ? 'He asked for something: the answer itself is in the first or second line, in plain words, exact and whole. Then the shape gets on with it.' : '',
    'One real detail is plenty for a line, most need none, and nobody recites records: no ids, counts, timestamps or file names unless that is the very thing he asked for. Nobody gives advice or a next step unless the plan has one under WHAT WOULD HELP, and then one voice says it once, in passing, never in the last line. End on whatever is funniest, oddest or truest, mid-scene if need be: no summing up, no moral.',
    found.length ? `THIS THREAD'S HABITS, counted over its last ${spoke.length} lines. Those earlier lines are not the model; break every one of these now:\n${found.map((x) => `- ${x}`).join('\n')}` : '',
    now,
    replies,
  ].filter(Boolean).join('\n\n');
}

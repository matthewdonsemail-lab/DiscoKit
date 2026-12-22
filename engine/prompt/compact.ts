// Compaction: a thread's older lines are folded into a running summary, so every turn sees
// the whole story: the summary, then every line since, word for word. It's measured on the
// thread alone. (The fixed context is some 685k tokens and a long thread adds under 30k, so
// a limit on the whole request never came, and older lines were dropped with no summary.)
// Pure: on a computer and in a browser.
import { PLAYER } from '../config/player.ts';
import { tokensOf } from '../utils/text.ts';
import type { ChatMessage, ContextInfo, Turn } from '../types/index.ts';

export const FOLD_AT = 12_000; // tokens of the thread word for word: past this, the older ones are folded
export const KEEP = 4_000; // and about this much of the newest is kept as it was said
export const SUMMARY_TOKENS = 6000;

const lineOf = (t: Turn) => `${t.who === 'You' ? PLAYER : t.who}: ${t.text}`;
const sizeOf = (turns: Turn[]) => tokensOf(turns.map(lineOf).join('\n'));

// The last line to fold, or null when it's not time yet. What's kept starts on something the
// player said, so no exchange is cut in half.
export function foldTo(turns: Turn[], summaryUpTo: number): number | null {
  const from = summaryUpTo + 1;
  if (sizeOf(turns.slice(from)) <= FOLD_AT) return null;
  let kept = 0;
  let start = turns.length;
  while (start > from && kept < KEEP) kept += sizeOf([turns[--start]!]);
  while (start > from && turns[start]!.who !== 'You') start--;
  return start > from ? start - 1 : null;
}

export function foldMessages(turns: Turn[], summary: string | null, summaryUpTo: number, upTo: number): ChatMessage[] {
  return [
    { role: 'system', content: `You keep the running story of a Disco Elysium game played on ${PLAYER}'s real life: the 24 skills and his thoughts talking to him. Write the story so far as a dense summary, in plain prose: what he said and asked, what he was going through, what the skills told him and found out (keep every real fact, number, name, date and place exactly), how they disagreed, what he decided, what was left open. Fold the earlier summary in, keeping its facts. No more than about 3,000 words.` },
    { role: 'user', content: `${summary ? `THE STORY SO FAR:\n${summary}\n\n` : ''}WHAT HAPPENED NEXT:\n${turns.slice(summaryUpTo + 1, upTo + 1).map(lineOf).join('\n')}` },
  ];
}

// The summary as the prompts carry it.
export const storySoFar = (summary: string | null | undefined): ChatMessage[] =>
  summary ? [{ role: 'system', content: `THE STORY SO FAR (the earlier lines of this thread, summarised):\n${summary}` }] : [];

// What the page shows: the thread against where it folds, and what a turn sends in all.
export function contextInfo(turns: Turn[], summary: string | null, summaryUpTo: number, fixed: number, lastPrompt: number | null): ContextInfo {
  const after = turns.slice(summaryUpTo + 1);
  const words = sizeOf(after);
  const sum = summary ? tokensOf(summary) : 0;
  return { total: fixed + sum + words, fixed, summary: sum, turns: words, turnCount: after.length, compacted: summaryUpTo + 1, compactAt: FOLD_AT, untilCompaction: Math.max(0, FOLD_AT - words), lastPrompt };
}

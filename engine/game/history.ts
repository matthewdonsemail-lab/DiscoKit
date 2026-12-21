// The thread as SubQ sees it: the player's lines as user turns, each turn's voices as one assistant
// reply; how much of the window that takes; and compaction, which folds the older turns into
// a summary once it's near the point where SubQ gets less accurate.
import { PLAYER } from '../config/player.ts';
import { savant } from '../subq/index.ts';
import { COMPACT_AT, KEEP_TURNS, WINDOW } from '../constants/context.ts';
import { tokensOf } from '../utils/text.ts';
import { prefixOf } from './prefix.ts';
import type { GameContext } from './context.ts';
import type { ContextInfo, Thread } from '../types/index.ts';

export { threadMessages, recentHistory } from '../prompt/history.ts';
import { recentHistory } from '../prompt/history.ts';

// What goes to SubQ each turn, in tokens: the fixed context, the thread's summary (if it
// was compacted) and its turns since; against where compaction kicks in and the window.
export function contextNow(ctx: GameContext, thread: Thread): ContextInfo {
  const after = thread.turns.slice(thread.summaryUpTo + 1);
  const fixed = prefixOf(ctx).tokens;
  const summary = thread.summary ? tokensOf(thread.summary) : 0;
  const turns = tokensOf(recentHistory(after));
  const total = fixed + summary + turns;
  return { total, fixed, summary, turns, turnCount: after.length, compacted: thread.summaryUpTo + 1, compactAt: COMPACT_AT, window: WINDOW, untilCompaction: Math.max(0, COMPACT_AT - total), lastPrompt: ctx.peek()?.lastPrompt ?? null };
}

// Fold the thread's older turns into its summary, keeping the newest word for word.
export async function compact(ctx: GameContext, thread: Thread): Promise<boolean> {
  const { db } = ctx.init();
  const from = thread.summaryUpTo + 1;
  const upTo = thread.turns.length - KEEP_TURNS - 1;
  if (upTo < from) return false;
  const old = thread.turns.slice(from, upTo + 1).map((t) => `${t.who === 'You' ? PLAYER : t.who}: ${t.text}`).join('\n');
  const out = await savant([
    { role: 'system', content: `You keep the running story of a Disco Elysium game played on ${PLAYER}'s real life: the 24 skills and his thoughts talking to him. Write the story so far as a dense summary, in plain prose: what he said and asked, what he was going through, what the skills told him and found out (keep every real fact, number, name and place exactly), how they disagreed, what was left open. Fold the earlier summary in. No more than about 3,000 words.` },
    { role: 'user', content: `${thread.summary ? `THE STORY SO FAR:\n${thread.summary}\n\n` : ''}WHAT HAPPENED NEXT:\n${old}` },
  ], 6000);
  if (!out.text) return false;
  db.prepare('update threads set summary = ?, summaryUpTo = ? where id = ?').run(out.text, upTo, thread.id);
  console.log(`[life] compacted thread ${thread.id}: turns ${from}-${upTo} folded into a summary of ~${tokensOf(out.text).toLocaleString()} tokens`);
  return true;
}

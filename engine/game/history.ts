// The thread as SubQ sees it: how much of it goes out, and compaction, which folds the older
// lines into a summary (prompt/compact.ts).
import { savant } from '../subq/index.ts';
import { contextInfo, foldMessages, foldTo, SUMMARY_TOKENS } from '../prompt/compact.ts';
import { tokensOf } from '../utils/text.ts';
import { prefixOf } from './prefix.ts';
import type { GameContext } from './context.ts';
import type { ContextInfo, Thread } from '../types/index.ts';

export { threadMessages, recentHistory } from '../prompt/history.ts';

export const contextNow = (ctx: GameContext, thread: Thread): ContextInfo =>
  contextInfo(thread.turns, thread.summary, thread.summaryUpTo, prefixOf(ctx).tokens, ctx.peek()?.lastPrompt ?? null);

// Fold the thread's older lines into its summary once there are enough of them. Run after a
// turn, on its own, so nobody waits for it; if it fails nothing is lost, and the next turn
// tries again.
const folding = new Set<number>();
export async function compact(ctx: GameContext, thread: Thread): Promise<boolean> {
  const upTo = foldTo(thread.turns, thread.summaryUpTo);
  if (upTo == null || folding.has(thread.id)) return false;
  folding.add(thread.id);
  try {
    const out = await savant(foldMessages(thread.turns, thread.summary, thread.summaryUpTo, upTo), SUMMARY_TOKENS);
    if (!out.text?.trim()) return false;
    ctx.init().db.prepare('update threads set summary = ?, summaryUpTo = ? where id = ?').run(out.text, upTo, thread.id);
    console.log(`[life] compacted thread ${thread.id}: lines ${thread.summaryUpTo + 1}-${upTo} folded into a summary of ~${tokensOf(out.text).toLocaleString()} tokens`);
    return true;
  } finally {
    folding.delete(thread.id);
  }
}

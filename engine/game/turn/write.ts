// The writing pass: the skills' lines and his options, as JSON. With a plan the lookups are
// done, so one call; without one it may look things up itself. Savant's reply should be
// JSON; if it isn't (cut off at the token limit, or a stray quote), it's saved to
// data/replies for a look, and asked for once more.
import { TOOLS } from '../../tools/index.ts';
import { savant, savantWithTools, parseReply, keepFailed, type Reply } from '../../subq/index.ts';
import { REPLY_TOKENS } from '../../constants/context.ts';
import type { GameContext } from '../context.ts';
import type { ChatMessage, Emit, SavantResult, TimingStep } from '../../types/index.ts';

const asError = (e: unknown) => (e instanceof Error ? e : new Error(String(e)));

export async function writeLines(ctx: GameContext, messages: ChatMessage[], { plan, asked, emit, timing, onGiveUp }: { plan: string | null; asked: boolean; emit: Emit; timing: TimingStep[]; onGiveUp: () => void }): Promise<{ reply: Reply; out: SavantResult }> {
  emit({ type: 'thinking', stage: 'writing' });
  // Savant is a reasoning model: its hidden reasoning counts against this limit too, so
  // leave plenty for both (at 4,000 the lines were being squeezed or cut off).
  let out: SavantResult;
  if (plan) {
    const at = Date.now();
    out = await savant(messages, REPLY_TOKENS);
    timing.push({ label: 'SubQ, writing the lines', ms: Date.now() - at, detail: `${(out.usage.prompt_tokens ?? 0).toLocaleString()} tokens in (${(out.usage.prompt_tokens_details?.cached_tokens ?? 0).toLocaleString()} cached), ${(out.usage.completion_tokens ?? 0).toLocaleString()} out` });
  } else out = await savantWithTools(messages, REPLY_TOKENS, ctx.tools, emit, asked, timing);
  try {
    return { reply: parseReply(out.text), out };
  } catch (e) {
    const err = asError(e);
    keepFailed(out, err);
    // Asked again with everything it looked up still in front of it.
    const again: ChatMessage[] = [...(out.convo ?? messages), { role: 'assistant', content: out.text || '(empty)' }, { role: 'system', content: `That reply wasn't valid JSON (${out.finish === 'length' ? 'it was cut off' : err.message}). Send the whole reply again as valid JSON only, shorter if it needs to be, with no bare double quotes inside strings.` }];
    out = await savant(again, REPLY_TOKENS, out.convo ? TOOLS : null, out.convo ? 'none' : null);
    try {
      return { reply: parseReply(out.text), out };
    } catch (e2) {
      keepFailed(out, asError(e2));
      // Take your message back out, so it isn't left saved with no answer.
      onGiveUp();
      throw new Error('Savant\'s reply did not parse twice; your message wasn\'t saved, send it again');
    }
  }
}

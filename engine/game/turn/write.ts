// The writing pass: the skills' lines and his options, as JSON, each line handed on as soon
// as it's written (subq/lines.ts). With a plan the lookups are done, so one call; without one
// it may look things up itself, and its lines come together at the end. A reply that isn't
// JSON (cut off at the token limit, or a stray quote) is saved to data/replies for a look,
// and asked for once more.
import { TOOLS } from '../../tools/index.ts';
import { savant, savantWithTools, streamLines, keepFailed, type Reply, type ReplyLine } from '../../subq/index.ts';
import { REPLY_TOKENS } from '../../constants/context.ts';
import type { GameContext } from '../context.ts';
import type { ChatMessage, Emit, SavantResult, TimingStep } from '../../types/index.ts';

export async function writeLines(ctx: GameContext, messages: ChatMessage[], { plan, asked, emit, timing, onLine, linesMust }: { linesMust: boolean; plan: string | null; asked: boolean; emit: Emit; timing: TimingStep[]; onLine: (line: ReplyLine) => void }): Promise<{ reply: Reply; out: SavantResult }> {
  emit({ type: 'thinking', stage: 'writing' });
  const at = Date.now();
  let lineMs = 0; // when the first line was finished
  return streamLines({
    messages,
    // Savant is a reasoning model: its hidden reasoning counts against this limit too, so
    // leave plenty for both (at 4,000 the lines were being squeezed or cut off).
    ask: async (onText) => {
      if (!plan) return savantWithTools(messages, REPLY_TOKENS, ctx.tools, emit, asked, timing);
      // The silence before its first word is a step of its own, apart from the writing.
      let firstAt = 0;
      const out = await savant(messages, REPLY_TOKENS, null, null, (text) => {
        if (!firstAt) timing.push({ label: 'SubQ, reading and thinking before its first word', ms: (firstAt = Date.now()) - at });
        return onText(text);
      });
      const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
      timing.push({ label: 'SubQ, writing the lines', ms: Date.now() - (firstAt || at), detail: `${(out.usage.prompt_tokens ?? 0).toLocaleString()} tokens in (${(out.usage.prompt_tokens_details?.cached_tokens ?? 0).toLocaleString()} cached), ${(out.usage.completion_tokens ?? 0).toLocaleString()} out${out.firstMs != null ? `; first word after ${secs(out.firstMs)}` : ''}${lineMs ? `, first line after ${secs(lineMs)}` : ''}` });
      return out;
    },
    // Asked again with everything it looked up still in front of it.
    again: (retry, onText, first) => savant(retry, REPLY_TOKENS, first.convo ? TOOLS : null, first.convo ? 'none' : null, onText),
    onLine: (line) => {
      lineMs ||= Date.now() - at;
      onLine(line);
    },
    onFail: keepFailed,
    linesMust,
  });
}

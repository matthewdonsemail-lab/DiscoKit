// SubQ as the model behind a pi agent (pi-agent-core's streamFn): pi keeps the conversation and
// runs the tools, and each request goes out through the game's own connection (subq/savant.ts),
// paced and retried like every other.
import { createAssistantMessageEventStream, type AssistantMessage, type JsonObject, type Message, type Model, type SystemMessage } from '@earendil-works/pi-ai';
import type { StreamFn } from '@earendil-works/pi-agent-core';
import { savant } from '../subq/index.ts';
import { SUBQ_MODEL, SUBQ_URL } from '../constants/subq.ts';
import type { ChatMessage, SavantResult, ToolDefinition, Usage } from '../types/index.ts';

export const SUBQ: Model<'openai-completions'> = {
  id: SUBQ_MODEL, name: 'SubQ Savant', api: 'openai-completions', provider: 'subq', baseUrl: SUBQ_URL,
  reasoning: true, input: ['text'], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 1_000_000, maxTokens: 16_000,
};

const textOf = (content: string | readonly { type: string }[]): string =>
  typeof content === 'string' ? content : content.map((c) => (c.type === 'text' ? (c as { type: 'text'; text: string }).text : '')).join('');

// pi's conversation as SubQ takes it. The tools go with the request, not in the messages.
export function toChat(messages: readonly (Message | SystemMessage)[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    if (m.role === 'toolResult') out.push({ role: 'tool', tool_call_id: m.toolCallId, content: textOf(m.content) || '(nothing came back)' });
    else if (m.role === 'assistant') {
      const calls = m.content.filter((c) => c.type === 'toolCall');
      const thought = m.content.map((c) => (c.type === 'thinking' ? c.thinking : '')).join('');
      const text = textOf(m.content);
      if (!text && !calls.length) continue; // one that failed: nothing to send back
      out.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: JSON.stringify(c.arguments) } })) } : {}), ...(thought ? { reasoning: thought } : {}) });
    } else {
      const text = textOf(m.content);
      if (text) out.push({ role: m.role, content: text });
    }
  }
  return out;
}

const argsOf = (raw: string | undefined): JsonObject => {
  try {
    const v = JSON.parse(raw || '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as JsonObject) : {};
  } catch {
    return {};
  }
};

// SubQ's answer as pi keeps it.
export function fromChat(out: SavantResult): AssistantMessage {
  const u = out.usage;
  const cached = u.prompt_tokens_details?.cached_tokens ?? 0;
  const calls = out.message.tool_calls ?? [];
  const content: AssistantMessage['content'] = [];
  if (out.message.reasoning) content.push({ type: 'thinking', thinking: out.message.reasoning });
  if (out.text) content.push({ type: 'text', text: out.text });
  for (const c of calls) content.push({ type: 'toolCall', id: c.id, name: c.function?.name ?? '', arguments: argsOf(c.function?.arguments) });
  return {
    role: 'assistant', content, api: SUBQ.api, provider: SUBQ.provider, model: SUBQ.id, timestamp: Date.now(),
    stopReason: calls.length ? 'toolUse' : out.finish === 'length' ? 'length' : 'stop',
    usage: { input: (u.prompt_tokens ?? 0) - cached, output: u.completion_tokens ?? 0, cacheRead: cached, cacheWrite: 0, totalTokens: (u.prompt_tokens ?? 0) + (u.completion_tokens ?? 0), cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
  };
}

export function subqStream(tools: readonly ToolDefinition[], maxTokens: number, onUsage: (u: Usage) => void = () => {}, send = savant): StreamFn {
  return (_model, context, options) => {
    const stream = createAssistantMessageEventStream();
    const failed = (reason: 'aborted' | 'error', why: string) => stream.push({ type: 'error', reason, error: { ...fromChat({ text: '', usage: {}, message: {} }), stopReason: reason, errorMessage: why } });
    void (async () => {
      const signal = options?.signal;
      // Told to stop while SubQ is still writing: it's let go of at once, whatever comes back.
      const stopped = new Promise<null>((ok) => (signal?.aborted ? ok(null) : signal?.addEventListener('abort', () => ok(null), { once: true })));
      try {
        const out = await Promise.race([send(toChat(context.messages), maxTokens, tools.length ? tools : null), stopped]);
        if (!out) return failed('aborted', 'stopped');
        onUsage(out.usage);
        const message = fromChat(out);
        stream.push({ type: 'start', partial: message });
        stream.push({ type: 'done', reason: message.stopReason as 'stop' | 'length' | 'toolUse', message });
      } catch (e) {
        failed('error', e instanceof Error ? e.message : String(e));
      }
    })();
    return stream;
  };
}

// One chat request to SubQ, streamed: what it asks for, and its answer read as it arrives.
// Pure: runs on a computer and in a browser.
import type { AssistantMessage, ChatMessage, SavantResult, ToolCall, ToolDefinition, Usage } from '../types/index.ts';

// All the answer's text so far, each time more of it arrives.
export type OnText = (soFar: string) => void;

// The stream stopped before SubQ said it was done. What had arrived is in text.
export class StreamCut extends Error {
  text: string;
  constructor(text: string) {
    super('SubQ stopped in the middle of its reply');
    this.text = text;
  }
}

// Requests that start the same way get the same key, so SubQ sends them where that start (some
// 700k tokens of it) is already read. Without one, the next turn often missed it.
// (cyrb53: quick, and only has to tell one start from another.)
export function cacheKeyOf(messages: readonly ChatMessage[]): string {
  const text = String(messages[0]?.content ?? '');
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `discokit-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}

export function chatBody(model: string, messages: ChatMessage[], maxTokens: number, tools: readonly ToolDefinition[] | null, toolChoice: string | null, effort = 'low'): Record<string, unknown> {
  return {
    model, messages, max_tokens: maxTokens,
    ...(tools ? { tools } : {}),
    ...(tools && toolChoice ? { tool_choice: toolChoice } : {}),
    prompt_cache_key: cacheKeyOf(messages),
    reasoning_effort: effort,
    stream: true,
    stream_options: { include_usage: true },
  };
}

interface Chunk {
  usage?: Usage | null;
  choices?: { delta?: { content?: string | null; reasoning?: string | null; tool_calls?: (ToolCall & { index?: number })[] }; message?: AssistantMessage; finish_reason?: string | null }[];
}

// askedAt: when the request went out, so the result can say how long the first word took.
export async function readChat(res: Response, onText: OnText | null, askedAt: number): Promise<SavantResult> {
  // An API that answers in one piece all the same.
  if (!/event-stream/i.test(res.headers.get('content-type') ?? '')) {
    const body = (await res.json()) as Chunk;
    const message = body.choices?.[0]?.message ?? {};
    const text = String(message.content ?? '').trim();
    if (text) onText?.(text);
    return { text, usage: body.usage ?? {}, finish: body.choices?.[0]?.finish_reason ?? undefined, message };
  }
  let text = '', reasoning = '', usage: Usage = {}, finish: string | undefined, firstMs: number | undefined, done = false;
  const calls: ToolCall[] = [];
  const take = (data: string) => {
    if (data === '[DONE]') return void (done = true);
    const chunk = JSON.parse(data) as Chunk;
    if (chunk.usage) usage = chunk.usage;
    const choice = chunk.choices?.[0];
    if (!choice) return;
    if (choice.finish_reason) finish = choice.finish_reason;
    const { content, reasoning: thought, tool_calls } = choice.delta ?? {};
    if (thought) reasoning += thought;
    if ((content || tool_calls?.length) && firstMs == null) firstMs = Date.now() - askedAt;
    for (const c of tool_calls ?? []) {
      const at = c.index ?? 0;
      const call = (calls[at] ??= { id: '', type: 'function', function: { name: '', arguments: '' } });
      if (c.id) call.id = c.id;
      if (c.function?.name) call.function!.name += c.function.name;
      if (c.function?.arguments) call.function!.arguments += c.function.arguments;
    }
    if (content) {
      text += content;
      onText?.(text);
    }
  };
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  while (!done) {
    let part: Awaited<ReturnType<typeof reader.read>>;
    try {
      part = await reader.read();
    } catch {
      throw new StreamCut(text); // the connection dropped
    }
    buf += part.done ? '\n' : decoder.decode(part.value, { stream: true });
    let nl: number;
    while (!done && (nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line.startsWith('data:')) take(line.slice(5).trim());
    }
    if (part.done) break;
  }
  if (!done) throw new StreamCut(text);
  void reader.cancel().catch(() => {});
  const asked = calls.filter(Boolean);
  return { text: text.trim(), usage, finish, firstMs, message: { content: text || null, ...(asked.length ? { tool_calls: asked } : {}), ...(reasoning ? { reasoning } : {}) } };
}

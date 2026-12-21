// One request to SubQ Savant, paced and retried on a rate limit.
import { SUBQ_URL, SUBQ_MODEL, BUDGET } from '../constants/subq.ts';
import { sleep } from '../utils/async.ts';
import { subqKey } from './key.ts';
import { pace, roughTokens, sent, notifyWait } from './pace.ts';
import type { AssistantMessage, ChatMessage, SavantResult, ToolDefinition, Usage } from '../types/index.ts';

type ToolChoice = 'none' | 'auto' | 'required' | null;

interface ChatResponse {
  usage?: Usage;
  choices?: { message?: AssistantMessage; finish_reason?: string }[];
}

export async function savant(messages: ChatMessage[], maxTokens: number, tools: readonly ToolDefinition[] | null = null, toolChoice: ToolChoice = null, tries = 0): Promise<SavantResult> {
  const key = subqKey();
  if (!key) throw new Error('No SUBQ_API_KEY in the environment or ~/.buzz/.env.local');
  const estimate = roughTokens(messages) + (tools ? 4000 : 0) + maxTokens;
  await pace(estimate);
  const res = await fetch(SUBQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    // Savant only takes the default temperature.
    body: JSON.stringify({ model: SUBQ_MODEL, messages, max_tokens: maxTokens, ...(tools ? { tools } : {}), ...(tools && toolChoice ? { tool_choice: toolChoice } : {}) }),
  });
  // An API that won't take tool_choice: the same call without it.
  if (!res.ok && toolChoice && res.status === 400) return savant(messages, maxTokens, tools, null, tries);
  // Rate limited anyway: wait as long as SubQ says (or back off), then the same request again.
  if (res.status === 429 && tries < 6) {
    const said = (await res.text()).match(/try again in ([\d.]+)\s*(ms|s)/i);
    const wait = said ? Number(said[1]) * (said[2].toLowerCase() === 'ms' ? 1 : 1000) + 500 : 5000 * 2 ** tries;
    console.log(`[life] SubQ 429: rate limited; trying again in ${(wait / 1000).toFixed(1)}s (attempt ${tries + 2})`);
    notifyWait(wait);
    // Count it as a full minute's worth so the pacer holds back too.
    sent.push([Date.now(), BUDGET / 2]);
    await sleep(wait);
    return savant(messages, maxTokens, tools, toolChoice, tries + 1);
  }
  if (!res.ok) throw new Error(`SubQ ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as ChatResponse;
  const real = (body.usage?.prompt_tokens ?? 0) + (body.usage?.completion_tokens ?? 0);
  const mine = sent.findLast(([, t]) => t === estimate);
  if (real && mine) mine[1] = real;
  const message = body.choices?.[0]?.message ?? {};
  return { text: String(message.content ?? '').trim(), usage: body.usage ?? {}, finish: body.choices?.[0]?.finish_reason, message };
}

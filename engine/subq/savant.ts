// One request to SubQ Savant, streamed, paced and retried on a rate limit.
import { SUBQ_URL, SUBQ_MODEL, SUBQ_EFFORT, BUDGET } from '../constants/subq.ts';
import { sleep } from '../utils/async.ts';
import { subqKey } from './key.ts';
import { pace, roughTokens, sent, notifyWait } from './pace.ts';
import { chatBody, readChat, type OnText } from './stream.ts';
import type { ChatMessage, SavantResult, ToolDefinition } from '../types/index.ts';

type ToolChoice = 'none' | 'auto' | 'required' | null;

// Extras an API may refuse with a 400: left out from then on.
const refused = new Set<string>();

export async function savant(messages: ChatMessage[], maxTokens: number, tools: readonly ToolDefinition[] | null = null, toolChoice: ToolChoice = null, onText: OnText | null = null, tries = 0): Promise<SavantResult> {
  const key = subqKey();
  if (!key) throw new Error('No SUBQ_API_KEY in the environment or ~/.buzz/.env.local');
  const estimate = roughTokens(messages) + (tools ? 4000 : 0) + maxTokens;
  await pace(estimate);
  const askedAt = Date.now();
  // Savant only takes the default temperature.
  const body = chatBody(SUBQ_MODEL, messages, maxTokens, tools, toolChoice, SUBQ_EFFORT);
  for (const x of refused) delete body[x];
  const res = await fetch(SUBQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 400) {
    const why = await res.text();
    const extra = /reasoning/.test(why) ? 'reasoning_effort' : /stream_options|include_usage/.test(why) ? 'stream_options' : null;
    if (extra && !refused.has(extra)) {
      refused.add(extra);
      return savant(messages, maxTokens, tools, toolChoice, onText, tries);
    }
    // An API that won't take tool_choice: the same call without it.
    if (toolChoice) return savant(messages, maxTokens, tools, null, onText, tries);
    throw new Error(`SubQ 400: ${why.slice(0, 300)}`);
  }
  // Rate limited anyway: wait as long as SubQ says (or back off), then the same request again.
  if (res.status === 429 && tries < 6) {
    const said = (await res.text()).match(/try again in ([\d.]+)\s*(ms|s)/i);
    const wait = said ? Number(said[1]) * (said[2].toLowerCase() === 'ms' ? 1 : 1000) + 500 : 5000 * 2 ** tries;
    console.log(`[life] SubQ 429: rate limited; trying again in ${(wait / 1000).toFixed(1)}s (attempt ${tries + 2})`);
    notifyWait(wait);
    // Count it as a full minute's worth so the pacer holds back too.
    sent.push([Date.now(), BUDGET / 2]);
    await sleep(wait);
    return savant(messages, maxTokens, tools, toolChoice, onText, tries + 1);
  }
  if (!res.ok) throw new Error(`SubQ ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const out = await readChat(res, onText, askedAt);
  const real = (out.usage.prompt_tokens ?? 0) + (out.usage.completion_tokens ?? 0);
  const mine = sent.findLast(([, t]) => t === estimate);
  if (real && mine) mine[1] = real;
  return out;
}

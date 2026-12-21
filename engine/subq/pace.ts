// Pacing requests under SubQ's per-minute token limit: before each one, if the last minute's
// tokens plus this one would pass the budget, it waits until enough of them have aged out.
// A 429 that still happens is retried after the wait SubQ names (savant.ts).
import { BUDGET } from '../constants/subq.ts';
import { sleep } from '../utils/async.ts';
import type { ChatMessage } from '../types/index.ts';

// [time, tokens] over the last minute.
export const sent: [number, number][] = [];

let onWait: ((ms: number) => void) | null = null; // tells the page it's waiting
export function onRateWait(fn: ((ms: number) => void) | null): void {
  onWait = fn;
}
export const notifyWait = (ms: number): void => onWait?.(ms);

export async function pace(tokens: number): Promise<void> {
  for (;;) {
    const now = Date.now();
    while (sent.length && now - sent[0][0] > 60_000) sent.shift();
    const used = sent.reduce((n, [, t]) => n + t, 0);
    if (used + tokens <= BUDGET || !sent.length) break;
    // Wait for the oldest requests to age out until this one fits.
    let free = used + tokens - BUDGET, wait = 0;
    for (const [t, n] of sent) { free -= n; wait = t + 60_000 - now; if (free <= 0) break; }
    wait = Math.max(1000, wait + 250);
    console.log(`[life] SubQ pacing: ${used.toLocaleString()} tokens in the last minute; waiting ${(wait / 1000).toFixed(1)}s`);
    notifyWait(wait);
    await sleep(wait);
  }
  sent.push([Date.now(), tokens]);
}

// A quick token estimate for a request, before SubQ counts it.
export const roughTokens = (messages: ChatMessage[]): number =>
  Math.ceil(messages.reduce((n, m) => n + (typeof m.content === 'string' ? m.content.length : JSON.stringify(m.content ?? '').length) + JSON.stringify('tool_calls' in m ? m.tool_calls ?? '' : '').length, 0) / 3.6);

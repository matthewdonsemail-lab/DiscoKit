// A SubQ pass with the tools (tools/): Savant may read, search or keep notes first, as many
// rounds as it needs; each call and what it found goes back to it, and to the page, before
// it answers. Usage adds up across the rounds.
import { PLAYER } from '../config/player.ts';
import { TOOLS, describeCall, onlyReads } from '../tools/index.ts';
import { savant } from './savant.ts';
import type { CallTool, ChatMessage, Emit, SavantResult, TimingStep, Usage } from '../types/index.ts';

type UsageSum = Usage & { prompt_tokens: number; completion_tokens: number; prompt_tokens_details: { cached_tokens: number } };

export async function savantWithTools(
  messages: ChatMessage[],
  maxTokens: number,
  call: CallTool,
  emit: Emit,
  mustUse = false,
  timing: TimingStep[] = [],
  final = 'JSON only',
  label = 'SubQ',
): Promise<SavantResult> {
  // No cap on how many tool calls it makes: it looks things up until it's done. The one stop
  // is a loop: the same call with the same arguments a third time ends the looking.
  const seen = new Map<string, number>();
  let looping = false;
  const sum: UsageSum = { prompt_tokens: 0, completion_tokens: 0, prompt_tokens_details: { cached_tokens: 0 } };
  const add = (u: Usage) => {
    sum.prompt_tokens += u.prompt_tokens ?? 0;
    sum.largest = Math.max(sum.largest ?? 0, u.prompt_tokens ?? 0); // the biggest single request
    sum.completion_tokens += u.completion_tokens ?? 0;
    sum.prompt_tokens_details.cached_tokens += u.prompt_tokens_details?.cached_tokens ?? 0;
  };
  const convo: ChatMessage[] = [...messages];
  let nudged = false;
  let empties = 0;
  let looked = 0; // rounds that looked something up
  let working = false; // it's changing things, not only looking
  for (let round = 0; ; round++) {
    // The tools stay on offer every round (a conversation holding tool calls needs them);
    // once the rounds are spent it's told to write, and anything it still calls isn't run.
    const last = looping;
    if (last) convo.push({ role: 'system', content: `That is all the looking up for this turn. Now write the final reply from what you found: ${final}, no more tool calls.` });
    const askedAt = Date.now();
    const out = await savant(convo, maxTokens, TOOLS, last ? 'none' : null);
    const n = (out.message.tool_calls ?? []).length;
    const reasoned = out.usage.completion_tokens_details?.reasoning_tokens ?? 0;
    timing.push({ label: `${label}, round ${round + 1}`, ms: Date.now() - askedAt, detail: `${(out.usage.prompt_tokens ?? 0).toLocaleString()} tokens in (${(out.usage.prompt_tokens_details?.cached_tokens ?? 0).toLocaleString()} cached), ${(out.usage.completion_tokens ?? 0).toLocaleString()} out (${reasoned.toLocaleString()} of them reasoning)${out.firstMs != null ? `, first word after ${(out.firstMs / 1000).toFixed(1)}s` : ''}, stopped: ${out.finish}${n ? `; asked for ${n} ${n === 1 ? 'lookup' : 'lookups'}` : '; wrote the lines'}` });
    console.log(`[life] SubQ round ${round + 1}: ${(out.usage.completion_tokens ?? 0).toLocaleString()} out, ${reasoned.toLocaleString()} reasoning, stopped: ${out.finish}`);
    add(out.usage);
    const calls = out.message.tool_calls ?? [];
    // Asked to look something up but it answered without looking: told once, firmly, to call.
    // (Unless it gave the work to the voices: they do it themselves, game/turn/room.ts.)
    if (!calls.length && mustUse && !nudged && round === 0 && !/^\W*THE JOBS\W*(?!none\b|THE )\w/im.test(out.text)) {
      nudged = true;
      console.log('[life] tools: asked to look something up but no tool was called; nudging once');
      convo.push({ role: 'system', content: `You answered without calling a tool, but ${PLAYER} asked you to look something up or do something. Do not write the lines yet. Call the tools now (bash, read, web_search or web_read) to get the real answer.` });
      continue;
    }
    if (!calls.length) {
      // An empty answer: asked again for the reply itself, twice at most.
      if (!out.text && empties++ < 2) {
        console.log('[life] tools: empty reply; asking again for the JSON');
        convo.push({ role: 'system', content: `Your reply was empty. Write the final reply now: ${final}, from what you found.` });
        continue;
      }
      return { ...out, usage: sum, convo };
    }
    convo.push({ role: 'assistant', content: out.message.content ?? null, tool_calls: calls, ...(out.message.reasoning ? { reasoning: out.message.reasoning } : {}) });
    // Lookups that only read run side by side; anything that could change something keeps its turn.
    const argsOf = (c: (typeof calls)[number]) => { try { return JSON.parse(c.function?.arguments || '{}') as Record<string, unknown>; } catch { return {}; } };
    const together = calls.every((c) => onlyReads(c.function?.name ?? '', argsOf(c)));
    const answers: Promise<ChatMessage>[] = [];
    for (const c of calls) {
      const args = argsOf(c);
      const name = c.function?.name;
      if (last) {
        answers.push(Promise.resolve({ role: 'tool', tool_call_id: c.id, content: 'Not run: no more lookups this turn. Write the reply now.' }));
        continue;
      }
      const key = `${name}|${JSON.stringify({ ...args, about: undefined })}`;
      const times = (seen.get(key) ?? 0) + 1;
      seen.set(key, times);
      if (times >= 3) {
        looping = true;
        console.log(`[life] tools: the same ${name} call a third time; stopping the lookups`);
        answers.push(Promise.resolve({ role: 'tool', tool_call_id: c.id, content: 'Not run: you have made this exact call twice already. Write the reply now from what you found.' }));
        continue;
      }
      // Something was changed: checking the same thing again after it isn't going in circles.
      if (name === 'write' || name === 'edit') for (const k of [...seen.keys()]) if (!/^(write|edit)\|/.test(k)) seen.delete(k);
      if (!onlyReads(name ?? '', args)) working = true;
      const said = describeCall(name ?? '', args);
      emit({ type: 'tool', stage: 'call', id: c.id, name, args, what: said.what, doing: said.doing });
      const calledAt = Date.now();
      const running = call(name ?? '', args).then((result): ChatMessage => {
        timing.push({ label: `Lookup: ${said.doing}`, ms: Date.now() - calledAt, detail: `${name}, ${result.length.toLocaleString()} characters back` });
        console.log(`[life] tool ${name}: ${said.doing} | ${said.what.slice(0, 100)} -> ${result.length} chars${/^Not allowed|^Failed|^Could not/.test(result) ? ` (${result.slice(0, 80)})` : ''}`);
        emit({ type: 'tool', stage: 'result', id: c.id, name, result: result.slice(0, 1500), size: result.length });
        return { role: 'tool', tool_call_id: c.id, content: result };
      });
      answers.push(running);
      if (!together) await running;
    }
    convo.push(...(await Promise.all(answers)));
    // Never stopped, only asked: each further round is another ten seconds or so of waiting.
    // Not while it's in the middle of making something: half a change is worse than a wait.
    if (!last && ++looked >= 2 && !working) convo.push({ role: 'system', content: `That was round ${looked} of looking things up, and ${PLAYER} is waiting. If what you have answers it, write the reply now; saying what the record doesn't hold is an answer too. If something it can't do without is still missing, ask for all of it in one go.` });
    if (last && calls.length) return { ...out, usage: sum, convo };
  }
}

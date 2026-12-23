// THINK, THEN WRITE. First a plain pass with no roleplay and no game lines (a slim
// context, so its lookups are quick and cheap): what is he really asking, what's true in
// his own messages, the honest answer and what would help, and the angle each speaker
// takes. Every lookup happens here. Then the writing pass performs that plan (write.ts).
import { readFileSync } from 'node:fs';
import { savantWithTools } from '../../subq/index.ts';
import { planSystem } from '../../prompt/plan.ts';
import { TOOLS_TEXT } from '../../prompt/toolsText.ts';
import { REPO_FILES } from '../../constants/files.ts';
import { guardSends } from './sends.ts';
import { latest } from '../../life/index.ts';
import { threadMessages } from '../history.ts';
import { storySoFar } from '../../prompt/compact.ts';
import type { GameContext } from '../context.ts';
import type { ChatMessage, Emit, Thread, TimingStep } from '../../types/index.ts';

export interface PlanInput {
  thread: Thread;
  message: string;
  memories: string[];
  cabinetNow: string[];
  // Either who could speak (the plan chooses), or the speakers already fixed (a crisis).
  cast: string;
  // The shapes this turn could take (prompt/delivery.ts), or '' in a crisis.
  shapes: string;
  // The reference scenes the thread has followed, and their beats (prompt/ledger.ts), or ''.
  ledger: string;
  // The game's skills talking to each other, as examples for THE EXCHANGE (prompt/runs.ts).
  runs: string;
  // His clock (prompt/now.ts), the game's situations closest to this (prompt/situations.ts),
  // and something he said long ago that may come back (game/marks.ts), or ''.
  now: string;
  situations: string;
  callback: string;
  // What he could have said instead, and who his choices are making him (prompt/choices.ts).
  choices: string;
  // What's settled in the thread and what's already been put to him (prompt/settled.ts).
  settled: string;
  lost: boolean;
  circling: boolean;
  asked: boolean;
}

function planMessages(ctx: GameContext, { thread, message, memories, cabinetNow, cast, shapes, ledger, runs, now, situations, callback, choices, settled, lost, circling, asked }: PlanInput): ChatMessage[] {
  const notes = (() => { try { return readFileSync(ctx.file(REPO_FILES.notes), 'utf8').slice(-12000); } catch { return ''; } })();
  return [
    { role: 'system', content: planSystem(TOOLS_TEXT) },
    ...(notes ? [{ role: 'system' as const, content: `His notes (what's been kept about him):\n${notes}` }] : []),
    ...storySoFar(thread.summary),
    ...threadMessages(thread.turns.slice(thread.summaryUpTo + 1)),
    { role: 'user', content: message },
    { role: 'system', content: [
      settled,
      `His latest messages anywhere, newest first:\n${latest(15).join('\n')}`,
      memories.length ? `From his messages, about what he just said:\n${memories.join('\n')}` : '',
      cabinetNow.length ? `His Thought Cabinet:\n${cabinetNow.map((x) => `- ${x}`).join('\n')}` : '',
      cast,
      ledger,
      runs,
      situations,
      callback,
      choices,
      shapes,
      now,
      lost ? 'He could not follow the last turn: the answer must be plain enough to say in two short sentences.' : '',
      circling ? 'This has circled for several turns. The plan must break out of it: a different subject, a voice that is sick of this one, or a close. Not another reflection, and not another task.' : '',
      asked ? 'He asked you to look something up or do something: do it now with the tools, all the way, and put the finished thing under THE WORK.' : '',
    ].filter(Boolean).join('\n\n') },
  ];
}

// The plan, as plain text under its headings, or null if it came back empty.
export async function thinkItThrough(ctx: GameContext, input: PlanInput, emit: Emit, timing: TimingStep[]): Promise<string | null> {
  emit({ type: 'thinking', stage: 'planning' });
  const thinkAt = Date.now();
  const t = await savantWithTools(planMessages(ctx, input), 16000, guardSends(ctx.tools, input.thread.turns, input.message), emit, input.asked, timing, 'plain text under the headings', 'Thinking');
  timing.push({ label: 'Thinking it through, in all', ms: Date.now() - thinkAt, detail: `${(t.usage.prompt_tokens ?? 0).toLocaleString()} tokens in over the rounds` });
  return t.text || null;
}

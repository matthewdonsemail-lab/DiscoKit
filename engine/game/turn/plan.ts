// THINK, THEN WRITE. First a plain pass with no roleplay and no game lines (a slim
// context, so its lookups are quick and cheap): what is he really asking, what's true in
// his own messages, the honest answer and what would help, and the angle each speaker
// takes. Every lookup happens here. Then the writing pass performs that plan (write.ts).
import { readFileSync } from 'node:fs';
import { savantWithTools } from '../../subq/index.ts';
import { planSystem } from '../../prompt/plan.ts';
import { TOOLS_TEXT } from '../../prompt/toolsText.ts';
import { REPO_FILES } from '../../constants/files.ts';
import { latest } from '../../life/index.ts';
import { threadMessages } from '../history.ts';
import type { GameContext } from '../context.ts';
import type { Passive } from '../checks.ts';
import type { ChatMessage, Emit, SkillRank, Thought, Thread, TimingStep } from '../../types/index.ts';

export interface PlanInput {
  thread: Thread;
  message: string;
  memories: string[];
  cabinetNow: string[];
  speakers: SkillRank[];
  passives: Map<string, Passive>;
  thinking: Thought | null;
  lost: boolean;
  circling: boolean;
  asked: boolean;
  scenes: string;
}

function planMessages(ctx: GameContext, { thread, message, memories, cabinetNow, speakers, passives, thinking, lost, circling, asked, scenes }: PlanInput): ChatMessage[] {
  const notes = (() => { try { return readFileSync(ctx.file(REPO_FILES.notes), 'utf8').slice(-12000); } catch { return ''; } })();
  const cards = ctx.init().cards;
  return [
    { role: 'system', content: planSystem(TOOLS_TEXT) },
    ...(notes ? [{ role: 'system' as const, content: `His notes (what's been kept about him):\n${notes}` }] : []),
    ...(thread.summary ? [{ role: 'system' as const, content: `The thread so far, compacted:\n${thread.summary}` }] : []),
    ...threadMessages(thread.turns.slice(thread.summaryUpTo + 1).slice(-40)),
    { role: 'user', content: message },
    { role: 'system', content: [
      `His latest messages anywhere, newest first:\n${latest(15).join('\n')}`,
      memories.length ? `From his messages, about what he just said:\n${memories.join('\n')}` : '',
      cabinetNow.length ? `His Thought Cabinet:\n${cabinetNow.map((x) => `- ${x}`).join('\n')}` : '',
      `This turn's speakers, in order: ${speakers.map((sp) => { const c = cards?.[sp.id]; const pc = passives.get(sp.id)!; return `\n- ${sp.name} (${c?.ability ?? 'a skill'}): ${pc.success ? 'passed its check' : 'FAILED its check'}`; }).join('')}${thinking ? `\n- ${thinking.name}, a THOUGHT he holds: ${thinking.problem}` : ''}`,
      lost ? 'He could not follow the last turn: the answer must be plain enough to say in two short sentences.' : '',
      circling ? 'This has circled for several turns. The plan must move it forward: a concrete step, or a close.' : '',
      asked ? 'He asked you to look something up or do something: call the tools now, and put what you found under WHAT\'S TRUE.' : '',
      scenes ? `${scenes}\nUnder THE SPEAKERS, plan who notices what and in what order the way these scenes unfold: something noticed, given away a piece at a time, answered by another skill, and a thread he could pull on next.` : '',
    ].filter(Boolean).join('\n\n') },
  ];
}

// The plan, as plain text under its headings, or null if it came back empty.
export async function thinkItThrough(ctx: GameContext, input: PlanInput, emit: Emit, timing: TimingStep[]): Promise<string | null> {
  emit({ type: 'thinking', stage: 'planning' });
  const thinkAt = Date.now();
  const t = await savantWithTools(planMessages(ctx, input), 12000, ctx.tools, emit, input.asked, timing, 'plain text under the headings', 'Thinking');
  timing.push({ label: 'Thinking it through, in all', ms: Date.now() - thinkAt, detail: `${(t.usage.prompt_tokens ?? 0).toLocaleString()} tokens in over the rounds` });
  return t.text || null;
}

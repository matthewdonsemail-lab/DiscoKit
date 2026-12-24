// One voice as an agent of its own (pi's Agent, from @earendil-works/pi-agent-core), for the
// length of a turn. It keeps what it has heard and found, so each time it's asked it's only told
// what's new; it has the game's tools, and can go and use them before it answers; and it can be
// told what the others said while it's still working.
import { Agent, type AgentTool } from '@earendil-works/pi-agent-core';
import { SUBQ, subqStream } from './subqStream.ts';
import { TOOLS, describeCall } from '../tools/index.ts';
import { HEARD, SAY_FIRST, TELL, tellTool } from '../tools/tell.ts';
import { looksOnly, type Workshop } from './workshop.ts';
import type { ToolDefinition, Usage } from '../types/index.ts';

export interface Job { id: string; name: string; args: Record<string, unknown>; what: string; doing: string }

export interface VoiceAgentInput {
  name: string;
  system: string;
  workshop: Workshop;
  maxTokens: number;
  longest: number; // ms: one ask that takes longer is stopped
  // silent: it's the first thing it does this time, and it hasn't said what it's off to do.
  onCall?: (job: Job, silent: boolean) => void;
  // It says what it's doing (tools/tell.ts). Without this it isn't offered.
  onTell?: (text: string) => void;
  onResult?: (job: Job, result: string, ms: number) => void;
  onUsage?: (u: Usage) => void;
  tools?: readonly ToolDefinition[];
  send?: Parameters<typeof subqStream>[3];
}

export interface VoiceAgent {
  // What it answers, once it's done whatever it went to do.
  ask: (text: string) => Promise<string>;
  // While it's working: once the step it's on is done, before its next. false: it wasn't.
  hear: (text: string) => boolean;
  stop: () => void;
}

const SAME = 3; // the same call a third time is going in circles

export function createVoiceAgent({ name, system, workshop, maxTokens, longest, onCall, onTell, onResult, onUsage, tools: given = TOOLS, send }: VoiceAgentInput): VoiceAgent {
  const tools = onTell ? [tellTool(false), ...given] : given;
  const seen = new Map<string, number>();
  let said = false; // what it's off to do, since it was last asked
  let held = false; // and one change was held back until it did
  let until = Infinity; // from here on it answers from what it has
  const user = (content: string) => ({ role: 'user' as const, content, timestamp: Date.now() });
  const agent = new Agent({
    initialState: {
      systemPrompt: system,
      model: SUBQ,
      tools: tools.map((t): AgentTool => {
        const f = (t as { function: { name: string; description: string; parameters: object } }).function;
        return {
          name: f.name, label: f.name, description: f.description, parameters: f.parameters as AgentTool['parameters'],
          execute: async (id, raw) => {
            const args = (raw ?? {}) as Record<string, unknown>;
            if (f.name === TELL) {
              const text = String(args.text ?? '').trim();
              if (text) onTell?.(text);
              return { content: [{ type: 'text', text: HEARD }], details: undefined };
            }
            const job: Job = { id: `${name}:${id}`, name: f.name, args, ...describeCall(f.name, args) };
            workshop.start(name);
            onCall?.(job, !said);
            said = true;
            const at = Date.now();
            const result = await workshop.run(name, f.name, args);
            // Something was changed: looking at the same thing again after it isn't a circle.
            if (f.name === 'write' || f.name === 'edit') seen.clear();
            onResult?.(job, result, Date.now() - at);
            return { content: [{ type: 'text', text: result }], details: undefined };
          },
        };
      }),
    },
    streamFn: subqStream(tools, maxTokens, onUsage, send),
    steeringMode: 'all',
    beforeToolCall: async ({ assistantMessage, toolCall, args }) => {
      const given = (args ?? {}) as Record<string, unknown>;
      // Wherever among its calls it says so, it has said so.
      if (assistantMessage.content.some((c) => c.type === 'toolCall' && c.name === TELL)) said = true;
      if (toolCall.name === TELL) return undefined;
      const no = workshop.refuse(name, toolCall.name, given);
      if (no) return { block: true, reason: no };
      if (onTell && !said && !held && !looksOnly(toolCall.name, given)) { held = true; return { block: true, reason: SAY_FIRST }; }
      if (Date.now() > until) return { block: true, reason: 'Not run: he is waiting on you. Answer now, from what you have.' };
      const key = `${toolCall.name}|${JSON.stringify({ ...given, about: undefined })}`;
      const times = (seen.get(key) ?? 0) + 1;
      seen.set(key, times);
      return times >= SAME ? { block: true, reason: 'Not run: you have made this exact call twice already. Answer from what you have.' } : undefined;
    },
  });
  return {
    ask: async (text) => {
      until = Date.now() + longest * 0.6;
      said = held = false;
      const late = setTimeout(() => agent.abort(), longest);
      try {
        await agent.prompt(user(text));
        await agent.waitForIdle();
        const last = agent.state.messages.at(-1);
        if (last?.role !== 'assistant') return '';
        if (last.stopReason === 'error' || last.stopReason === 'aborted') throw new Error(last.errorMessage ?? last.stopReason);
        return last.content.map((c) => (c.type === 'text' ? c.text : '')).join('');
      } finally {
        clearTimeout(late);
        workshop.finish(name);
      }
    },
    hear: (text) => { if (!agent.state.isStreaming) return false; agent.steer(user(text)); return true; },
    stop: () => agent.abort(),
  };
}

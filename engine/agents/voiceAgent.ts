// One voice as an agent of its own (pi's Agent, from @earendil-works/pi-agent-core), for the
// length of a turn. It keeps what it has heard and found, so each time it's asked it's only told
// what's new; it has the game's tools, and can go and use them before it answers; and it can be
// told what the others said while it's still working.
import { Agent, type AgentTool } from '@earendil-works/pi-agent-core';
import { SUBQ, subqStream } from './subqStream.ts';
import { TOOLS, describeCall } from '../tools/index.ts';
import type { Workshop } from './workshop.ts';
import type { ToolDefinition, Usage } from '../types/index.ts';

export interface Job { id: string; name: string; args: Record<string, unknown>; what: string; doing: string }

export interface VoiceAgentInput {
  name: string;
  system: string;
  workshop: Workshop;
  maxTokens: number;
  longest: number; // ms: one ask that takes longer is stopped
  onCall?: (job: Job) => void;
  onResult?: (job: Job, result: string, ms: number) => void;
  onUsage?: (u: Usage) => void;
  tools?: readonly ToolDefinition[];
  send?: Parameters<typeof subqStream>[3];
}

export interface VoiceAgent {
  // What it answers, once it's done whatever it went to do.
  ask: (text: string) => Promise<string>;
  hear: (text: string) => void; // while it's working
  stop: () => void;
}

const SAME = 3; // the same call a third time is going in circles

export function createVoiceAgent({ name, system, workshop, maxTokens, longest, onCall, onResult, onUsage, tools = TOOLS, send }: VoiceAgentInput): VoiceAgent {
  const seen = new Map<string, number>();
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
            const job: Job = { id: `${name}:${id}`, name: f.name, args, ...describeCall(f.name, args) };
            workshop.start(name);
            onCall?.(job);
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
    beforeToolCall: async ({ toolCall, args }) => {
      const given = (args ?? {}) as Record<string, unknown>;
      const no = workshop.refuse(name, toolCall.name, given);
      if (no) return { block: true, reason: no };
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
    hear: (text) => { if (agent.state.isStreaming) agent.steer(user(text)); },
    stop: () => agent.abort(),
  };
}

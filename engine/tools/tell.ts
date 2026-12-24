// tell: saying out loud what's being done, while it's being done. Pi's agent writes a line to you
// before it goes and does something, and that is what makes it possible to steer; here it's a
// call of its own, so it's never left out and never mistaken for a line of the scene. It goes to
// him, on the page and spoken, and to the other voices, who can object.
// Run by whoever offers it (subq/withTools.ts, agents/voiceAgent.ts), not by tools/index.ts.
import { PLAYER } from '../config/player.ts';
import type { ToolDefinition } from '../types/index.ts';

export const TELL = 'tell';
// Rounds of work without a word before it's reminded, and before it may change nothing more
// until it has said something.
export const QUIET = 3;

const text = {
  type: 'string',
  description: `Up to 35 words, plain enough for somebody who can't see your screen: what you found or changed since you last spoke (if anything), what you're about to do, and why. Exact names. "The fetch script skips any company with no Crunchbase page, so I'm changing it to try Aviato next." No imagery, no jokes, nothing about tools or rounds.`,
};

// as: the thinking pass has no voice of its own, so it says which one speaks for it.
export const tellTool = (as: boolean): ToolDefinition => ({
  type: 'function',
  function: {
    name: TELL,
    description: `Say out loud to ${PLAYER} and the other voices what you're doing. He can't see what you're thinking, and he can steer you only if he knows. In the same round as the calls it's about, as the first of them, so it costs no time: with your first calls, before you change anything, when you change course, and when something turns out differently than you said.`,
    parameters: {
      type: 'object',
      properties: { text, ...(as ? { as: { type: 'string', description: 'the voice that says it: one of the skills who could speak this turn, the one whose kind of work this is. Keep to one for one piece of work.' } } : {}) },
      required: ['text'],
    },
  },
});

export const HEARD = 'Said. He and the voices heard it.';
export const SAY_FIRST = `Not run: you're about to change something and nobody has been told. Say what and why with ${TELL}, and make this call again in the same round.`;
export const KEEP_TELLING = `You're working without a word, and nobody can see what you're doing. Say with ${TELL}, alongside your next calls, what you've found or changed so far and what you're doing now.`;

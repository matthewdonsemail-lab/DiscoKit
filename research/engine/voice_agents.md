---
title: "Each voice doing its own jobs: pi and what's built on it"
tags: [discokit, pi, agents, voices]
status: active
created: 2026-12-23
---

# Each voice doing its own jobs

What matt asked for: today one thinking step does all the lookups, edits and reloads, and the
voices only talk. Find a system like pi where each voice can go off and do jobs itself.
Searched with `gh api` on 2026-12-23; read from the repos' own docs and source, nothing installed.

## Pick: pi itself, as a library

[earendil-works/pi](https://github.com/earendil-works/pi) (was `badlogic/pi-mono`; v1.11.0, MIT, 128,758 stars).
The part to use is [`@earendil-works/pi-agent-core`](https://github.com/earendil-works/pi/tree/main/packages/agent),
the agent loop on its own, without the terminal app.

| A voice needs | pi-agent-core has |
|---|---|
| to be its own agent | `new Agent({ initialState: { systemPrompt, model, tools, messages } })`, one per voice, in DiscoKit's own process |
| its own tools | `tools: AgentTool[]`, set per agent |
| to hear the others while it works | `agent.steer()` (goes in after its current tool calls), `agent.followUp()` (once it's done) |
| its work shown on the page | `agent.subscribe()`: `tool_execution_start`, `_update`, `_end`, `message_update` |
| sends still held for his yes | `beforeToolCall` can block a call: where `guardSends` goes |
| to stop | `agent.abort()`, `finishTurn` |
| SubQ | `streamFn` is ours to supply, and custom OpenAI-style endpoints are documented (`openai-completions` + `baseUrl`) |

Two voices editing one file: `withFileMutationQueue` (exported by `@earendil-works/pi-coding-agent`)
makes edits to the same file take turns, including Windows path casing. It stops them clashing
mid-write; it doesn't stop one undoing the other's idea.

Needs Node 22.19 or later (this computer has 26.14).

## The others

| Repo | Stars | Gives each agent its own tools | Fit here |
|---|---|---|---|
| [nicobailon/pi-subagents](https://github.com/nicobailon/pi-subagents) | 4,401 | yes | Closest ready-made: children run inside the parent pi process, can ask questions back, can be steered. But it's an extension to a pi session: a boss hands out jobs, voices don't choose their own |
| [can1357/oh-my-pi](https://github.com/can1357/oh-my-pi) | 41,844 | yes | A fork of pi. Subagents message each other directly (IRC-style), native on Windows, has an SDK. Much bigger, and built around Bun |
| [tintinweb/pi-subagents](https://github.com/tintinweb/pi-subagents) | 1,567 | yes | Each agent is addressable by name (`@name`), steerable mid-job. Also a pi extension |
| [nicobailon/pi-messenger](https://github.com/nicobailon/pi-messenger) | 761 | yes | Best idea for the talk: a message wakes the agent, and files can be reserved. Lists macOS and Linux only; starts separate processes |
| [fabric-runtime/pi-fabric](https://github.com/fabric-runtime/pi-fabric) | 378 | yes | Long-lived actors, councils, shared state. A lot of system for this |
| [edxeth/pi-subagents](https://github.com/edxeth/pi-subagents) | 136 | yes | Terminal panes and `pi -p` processes: wrong shape for a web page |

## How it went in (built 2026-12-23)

1. `engine/agents/voiceAgent.ts`: one pi `Agent` per speaking voice, for one turn, with DiscoKit's
   own tools. It remembers the turn, so each time it's asked it's only told what's new.
2. `engine/agents/subqStream.ts`: SubQ as pi's `streamFn`, through the game's own `savant`, so
   pacing and retries stay in one place.
3. `engine/agents/workshop.ts`: lookups run side by side, changes one at a time, `reload` waits
   until nobody else is busy. Only a voice the plan gave a job to (THE JOBS) can change anything.
   This does the work `withFileMutationQueue` would have.
4. `engine/game/turn/room.ts` and `floor.ts`: a voice that goes off isn't waited for. The others
   talk on, `steer()` tells it what they say, and it's heard first when it's back. `guardSends`
   covers every voice's calls.
5. Asked what he should do, each voice gets its own case to fight for (THE CASES), and the one the
   others give it to has the last word.

Next loads pi as a plain Node package (`serverExternalPackages`). A full turn was played against a
stand-in for SubQ. Not yet played: a real SubQ turn with voices going off on their own.

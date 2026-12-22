# Streamed lines: research

[Research](__research__.md) · [Plan](../../../plans/engine/subq/stream_lines.md)

## Observations

From the 54 saved turns that kept their timings, 21 and 22 December 2026, all before this change (medians):

| | |
| --- | --- |
| Your message to the first line | 130 s |
| Thinking rounds, SubQ's part | 59 s |
| Writing step, prompt mostly cached (30 turns) | 36 s |
| Writing step, prompt mostly not cached (24 turns) | 58 s |

- About a fifth of what the writing step generates is the lines and options. The rest is hidden reasoning, which comes first. So streaming can only save the visible part: an estimated 5 s on a typical turn, 13 s or more on the longest tenth.
- Several cache misses came 3 to 6 minutes after a hit, with no restart in between. SubQ's documentation says `prompt_cache_key` makes a hit more likely. No request sent one.
- The documentation says a stream that ends before `data: [DONE]` has failed.
- It doesn't mention `stream_options` for this endpoint. If SubQ refuses it, the request is sent again without it.
- SubQ sometimes answers the writing step with nothing at all, twice running, and the turn fails. That happened before this change too, and isn't fixed by it.

Sources: [Chat Completions](https://docs.subq.ai/markdown/endpoints/chat-completions-api.md), [Models](https://docs.subq.ai/markdown/using-the-api/models.md).

## Proof strategy

The design is a TLA+ model in [`Lines.model`](../../../engine/subq/Lines.model/Lines.tla): a reply of five lines, a slip or a break at any moment, two tries. TLC explored all 145 reachable states and found no violation. When the second reply was made to show its lines again, TLC caught it. This checks the design. The code follows it by hand and is checked by tests.

[`lines.test.ts`](../../../engine/subq/lines.test.ts) runs the real request code against a stand-in for SubQ.

## After the change

One turn through the real game code and the real local voice, with a stand-in for SubQ writing about 70 tokens a second: the first line was handed over 4 s before SubQ had finished the fourth, and its voice was already being made. In the page, that line came up with its voice while the next one's was still being made.

Not measured yet: a real turn with SubQ, so neither the time saved nor the cache key's effect is confirmed. Each turn's own timing now shows how long the first word and the first line took, and how much was cached.

## Reasoning effort (23 December 2026)

Two real turns took 161 s and 119 s for 3 and 4 short lines. The thinking step was 55 s and 67 s, nearly all of it hidden reasoning (4,836 and 3,843 tokens); the writing step was 80 s and 41 s, with first words after 78 s and 40 s and nothing cached, because the prompts had just been edited. The planning prompt had also grown.

The [Chat Completions page](https://docs.subq.ai/markdown/endpoints/chat-completions-api.md) lists `reasoning_effort`: `low`, `high` or `max`, `high` by default. We never sent it. It is now `low`; `LIFE_SUBQ_EFFORT=high` puts it back. Not yet measured on a real turn.

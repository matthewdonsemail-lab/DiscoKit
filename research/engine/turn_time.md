# Where a turn's time goes

Every turn keeps a full breakdown in `turns.timing`, shown under its lines ("First voice after ...").

- `engine/game/turn/clock.ts` stamps each step with when it began, and names any time no step
  covers ("Unaccounted for"), so a hidden wait can't stay hidden.
- SubQ's silence before its first word is a step apart from its writing. A voice line says how
  long it waited for its place, for the model to load, for the speech and for the converting.
- The page adds what the player waited: sending to first voice, silence between voices, and
  the voices speaking (`PATCH /api/turn`).

## What was measured (December 2026)

| What | Before | After |
| --- | --- | --- |
| Prompt for the lines | 750,000 to 820,000 tokens | 175,000 to 198,000 |
| Wait for the first word, nothing cached | 66.9 s at 810,402 tokens | 26.4 s at 198,376 |
| Voice model falling asleep mid-turn | 20 to 24 s, in turns over 5 minutes idle | kept awake while a turn is written |
| Four lookups | 12.9 s one by one | 4.7 s side by side |
| Rebuilding the history after a start | about 20 s | 3.9 s |

One turn each for the first-word figures, and SubQ varies a lot: with 695,000 tokens cached
the big prompt also managed 13.6 s and 22.7 s.

Whole turns, sending to first voice: 51.7 s with no lookup, 71.1 s with one lookup straight after a
restart, 159.8 s with six lookups (before they were batched). The first voice is about 6 s of that.

The other large cost is rounds of lookups in the thinking pass. One turn used seven rounds of
one lookup each: 114.5 s of the 159.8 s before the first voice. The plan now asks for its
lookups together, and from the second round on is reminded that the player is waiting. It is
never cut off.

`LIFE_PROMPT=full` puts back every skill's lines and the longer history.

## A faster voice model, tried and not used

`english_18m_2026-10` (112 MB) against the current model (int8), five lines twice each, one
thread, then transcribed with Parakeet to see what was really said:

| Model | Mean time for a line | First sound | Lines said right |
| --- | --- | --- | --- |
| Current, 30 s voice samples | 4.9 s | 0.19 s | 10 of 10 |
| 18m, the same 30 s samples | 3.4 to 3.8 s | 0.12 to 0.14 s | none of 20; many never stopped |
| 18m, full precision, 10 s samples | 3.4 s | 0.16 s | 8 of 10, small slips in the others |

So it saves about 1.5 s a line at best, from a third of the voice sample, with slips.

The first sound comes in about 0.2 s from the model already in use. The wait for the first
voice is for the whole line to be made and then mastered, so playing it as it's made would save
more than a new model. Not built.

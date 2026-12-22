---
title: "Situations, odds and the clock: matching a turn to the game by what is happening"
tags: [writing, prompts, matching, mechanics, time, disco-elysium]
status: active
created: 2026-12-23
---

# Situations, odds and the clock

Code: `engine/constants/situations.ts`, `engine/prompt/situations.ts`, `engine/game/marks.ts`, `engine/prompt/now.ts`. Read from `data/disco-api/disco.db`.

## Situations

Scenes used to be matched to the wording of a message, after the plan was made. Asking to check the log tool found a church computer's log-in attempt. The best scores were only 0.28 to 0.42.

Now there are 49 kinds of moment, read out of the game's conversations of nine lines or more. Each has how a person would say it in real life, how the game plays it, and the lines it was read from (ids only; the words load from the local database).

1. MiniLM compares his message with the real-life phrasings and offers the closest three.
2. The plan sees those with their lines, and all the others in one line each, and names THE SITUATION. It knows the thread, so it can overrule the match. No extra SubQ call.
3. The writer gets that situation's mechanism, its lines and its whole conversations first, then the closest other scenes.

The online version offers the closest three by shared words, since it has no local model.

## What players say makes the game

- [Failing is the best part](https://www.pcgamer.com/why-i-love-failing-in-disco-elysium/): a failed check opens something. So a failed roll now gets its own instruction and the game's own example.
- [It remembers trivial choices](https://www.gamedeveloper.com/business/understanding-the-meaningless-micro-reactive-and-marvellous-writing-of-i-disco-elysium-i-). So every fourth turn, one thing he said at least five turns ago may come back in passing.
- Odds move for things you did. The game has 921 of these on its checks. The writer may point at up to three of his real turns; `oddsFrom` drops any that don't exist, each moves the target by one, and the odds card lists them.

## The clock

Nothing gave the model the time, so it guessed "tonight" in the afternoon and sent him to bed after he'd said to stop. Now both passes get his own clock, gaps between his messages are marked, and message dates are in his time zone. "Tonight" in an old line means the day it was written.

He is never told to sleep, rest or leave it till later unless he raises it. The prompt says so, and `withoutNags` cuts such sentences before they're shown. On the older save it caught 14 of 811 lines. It is off in a crisis turn. If every line of a turn were only that, the turn would come out empty; not seen.

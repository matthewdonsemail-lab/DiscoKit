---
title: "Replies and what they add up to: choices with consequences"
tags: [writing, prompts, choices, mechanics, disco-elysium]
status: active
created: 2026-12-23
---

# Replies and what they add up to

Code: `engine/constants/choices.ts`, `engine/prompt/choices.ts`. Numbers are measured from `data/disco-api/disco.db`.

## What the game does

- **Replies are talk.** Over 4,894 menus and 23,375 replies: 76% are spoken, 22% are thoughts he keeps to himself, 2% are gestures. About 6% open with an instruction. 36% ask something. Half are eight words or fewer. Ours had drifted into errands.
- **They are counted.** About a thousand replies quietly add to a counter: sorry, superstar, apocalypse, boring and art, four politics, honour, and how Kim feels about him. Enough of one, and a thought arrives that names him.
- **Trivial things come back.** A writer on the game calls this [micro-reactivity](https://www.gamedeveloper.com/business/understanding-the-meaningless-micro-reactive-and-marvellous-writing-of-i-disco-elysium-i-) and compares it to a good tabletop game master listening to you. Players describe [a partner mentioning at the end of the day that you wore one shoe](https://gutefabrik.com/one-cool-thing-doing-the-disco/).
- **It's about who you are.** Its writers say you can't change the world much, but have [deep control over what it means to you](https://www.gamedeveloper.com/design/player-agency-politics-and-narrative-design-in-disco-elysium-).

## In a turn

1. The plan reads his reply, picked or typed: who he's being (12 selves), which voice he backed, which he shut down. It is told what he could have said instead. All of it stays in the saved plan, so nothing else is stored.
2. One of the first lines has to follow from that choice.
3. A voice backed twice gives easier checks; one shut down twice, harder. The odds card says why.
4. The same self a second and third time gets noticed. The fourth is THE RECKONING: the voices quote his own words back, the thought arrives, and one red check is the real thing it was leading to.
5. Replies are dealt by kind (answer, ask, think, address the room, take a side, admit, refuse, gesture), so no two menus match. Errands are taken out in code, except one when he asked for something or at a reckoning. There are always at least three replies, so an errand can stay if too few others were written.

Anything said in a quiet turn, when he's hurting, never counts towards a self: feeling a failure is not a part he's playing. And if he says he has no food, money or place to be, the plan may offer one kind, practical thing.

---
title: "Why the voices went samey, and how the game is funny"
tags: [writing, prompts, disco-elysium]
status: active
created: 2026-12-23
---

# Why the voices went samey, and how the game is funny

Code: `engine/prompt/delivery.ts`, `engine/constants/shapes.ts`, `engine/cast/bits.ts`, `engine/prompt/plan.ts`.

## Measured

Every line the skills speak in `data/disco-api/disco.db` (14,048), against 118 lines from one thread.

| | The game | Ours |
| --- | --- | --- |
| Words in a line, typical | 14 | 40 |
| Lines of 12 words or fewer | 41% | 0% |
| Skill lines before someone else speaks | 1 (73%), 4 or more (3%) | 6 to 8, always |
| Opens with And, So, Then, But, Which... | 3% | 43% |
| "That's the...", "It's a..." | 3% | 25% |
| Has a figure in it | 3% | 23% |
| Stresses a \*word\* | 24% | 0% |
| Has a "!" | 11% | 0% |
| Asks something | 17% | 6% |

## Why

1. **The plan wrote the dialogue.** The thinking pass is told to be plain and never sees the skills' cards or lines, but THE EXCHANGE asked it what each voice says. The writing pass then copied it nearly word for word. Now a beat is a move (what the voice is after, 12 words or fewer), never wording.
2. **Every beat had to answer the one before**, so lines opened with "And", "So", "Then", "Contradicts".
3. **Every plan had to find something he should do**, so every turn ended in advice. It is now none unless he asks.
4. **Jokes were turned off by a guess.** A small local model scored how serious a message was; over 0.6 played it straight. A new hackathon scored 0.74, "I dont have anything" 0.72, and 9 of 17 turns were at 0.6 or over. The plan, which understands the message, now says play or quiet.
5. **One scene followed for ever.** The ledger kept its latest scene at the top: 16 beats over 17 turns went to two scenes. A scene is now let go after three beats.
6. **It read itself.** 30 exchanges of its own lines went back in as the example. Now 3, with only his words before that. The thinking pass still reads everything.
7. **Some plans weren't read.** A heading without a colon, or a plan that was only an exchange, lost the voices it had chosen (2 of 17 turns).
8. **A direct question always got the same shape.**

## How the game does it

Read from the script. Each is a shape in `constants/shapes.ts` pointing at the lines it came from: roll-call, terrible idea, slip, wrong thing, grand theory, rival accounts, speech and hecklers, the meeting. What they share: nobody is joking, each voice wants something small for itself, replies are tiny, and it stops the moment it lands.

What its writers and critics say, which fits:

- Keenan: the dialogue's job is texture rather than function, and each piece should be particular, strange and true to the character. [Game Developer, GDC 2021](https://gamedeveloper.com/business/understanding-the-meaningless-micro-reactive-and-marvellous-writing-of-i-disco-elysium-i-)
- Kurvitz: follow the stupid idea all the way down, and don't write to look good as a writer. [GameAnalytics, Rezzed 2018](https://www.gameanalytics.com/blog/disco-elysium-rezzed-2018-interview)
- An interjection matters because it changes how the player reads the choices after it, so his options should answer what a voice just said. [Game Developer blog](https://gamedeveloper.com/design/why-i-love-the-interjections-disco-elysium-)

## Not known

Whether SubQ's lines are funnier. The prompt was checked with a stand-in for SubQ; no paid turn has been written with it. `habits()` counts the table above over a thread's last 40 lines, so the next real turns can be measured the same way.

## Too short (23 December 2026)

The length rules overshot. Turns had run 215 to 430 words; under them three real turns ran 42, 20 and 60, and read as captions. The game's lines are short too (median 14 words), but a scene there strings many of them together, and ours is all he gets between replies. The target is now for the whole scene: 130 to 220 words, or 90 to 150 in a quiet turn, mostly 15 to 30 a line. `habits()` flags clipped lines as well as long ones, over the last 12.

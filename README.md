# DiscoKit

**Talk to the 24 skills and the Thought Cabinet of Disco Elysium about your own life.**

DiscoKit is a harness built on the UI and the voices of *Disco Elysium*, the 2019 RPG by ZA/UM (winner of Best Narrative, Best RPG, Best Independent Game and Fresh Indie Game at The Game Awards 2019). It runs local models, and it passes all of your context through to **SubQ Savant**, a 4M-token-context model, so the voices in your head can actually read your life.

It's built on top of **[log](https://log.listeningkit.com)** (log.listeningkit), which indexes all of your conversations (Discord, X, Instagram, Telegram, Slack, LinkedIn and more) into one local database. DiscoKit reads that database, so when Logic tells you what you said in July, it's quoting you.

![DiscoKit's way in: the logo over the skills' cards, Sign in with log](docs/screenshots/onboarding/home.png)

**[Play it on the web: discokit.pages.dev →](https://discokit.pages.dev)** Sign in with log and it reads your own messages (through log, from your log workspace), with SubQ Savant on your own SubQ API key (kept in your browser). Not signed in, "Look around first" plays a made-up player's life. Built by `npm run build:site` into `site/`; `functions/` does the sign-in and relays; CI deploys both.

![DiscoKit: the painting on the left, the voices on the right](docs/screenshots/explained/game.jpg)

> Every screenshot here uses **demo content**: a made-up player and a made-up conversation (`scripts/demo.ts`). `scripts/screenshots.ts`, `scripts/onboardingScreenshots.ts` and `scripts/phoneScreenshots.ts` put it on the page and take the shots, so nobody's real messages end up in the repo; `scripts/explainScreenshots.ts` adds the logo and the captions.

---

## The way in

The first time you open it, DiscoKit asks how it can read your life. **Sign in with log** goes through log's own sign-in (Google, GitHub or an email code) and its screen to approve DiscoKit, then comes back signed in. With log installed on your computer, you can play with that instead. Behind it, the skills' cards slide past in three tilted rows, the edges bent and iridescent, with the game's painting burned into them.

Then three shots of what it does, a short tour of the screen (the chat box, your options, the painting, your threads, everything else along the bottom), and you're ready.

![Three shots of what DiscoKit does, one at a time](docs/screenshots/onboarding/shots.jpg)

![The tour: the chat box lit, a card over it](docs/screenshots/onboarding/tour.jpg)

With log installed, everything reads from it on your computer. Signed in instead, each turn searches your messages through hosted log (while your log workspace is online). If you send a message with neither, the sign-in opens and nothing is sent.

---

## How a turn works

You say something, or pick an option. Then:

1. **The skills are weighed.** A local model (MiniLM, on your machine) ranks all 24 skills and every thought by what you *meant*, not just the words you used. Two to four of them step forward.
2. **Your messages are searched.** log finds the conversations that matter to what you just said.
3. **It thinks first, plainly.** SubQ reads your message, the thread, your notes and your messages, and looks things up with real tools, before anyone speaks. No roleplay yet: just what's true and what would help.
4. **Then the skills speak.** A second pass, with the whole game's worth of context, performs that plan in the skills' voices: Logic's deductions, Electrochemistry's bad advice, Volition holding you to one thing.
5. **They're voiced.** Every skill and 33 of the thoughts are cloned from the game's own audio and spoken locally with Kyutai Pocket TTS.

### The voices

![The voices answering, each in its own colour, with its passive check](docs/screenshots/explained/voices.jpg)

Each line comes from a skill, in its attribute's colour: Intellect cyan, Psyche purple, Physique red, Motorics yellow. Each one rolls a **passive check**, like in the game: 2d6 plus the skill's level against a difficulty set by what's at stake. A skill that fails doesn't trail off. It's confidently, specifically wrong (above, Electrochemistry thinks the answer is a fifth, shinier project), and another skill may call it out.

The skills' levels come from how you actually talk: someone who argues a lot has a strong Rhetoric. Thoughts from your Thought Cabinet speak too, as the idea itself.

### The thinking behind the turn

![The plan, as a tree: what he's really asking, what's true, the answer, what would help, the speakers](docs/screenshots/explained/plan.jpg)

Before any skill says a word, a plain pass works out the turn, and you can open it under your message:

- **What he's really asking:** the question under the question.
- **What's true:** the facts from your messages and lookups, with dates and your own words.
- **The answer:** said plainly.
- **What would help:** one concrete thing you can do.
- **The speakers:** the point each skill makes, and the wrong take of any skill that failed its check.

Links are live (in the red of a red check), and the people you talk to get their profile picture beside their name, straight from log.

### What it looked up

![The lookups: each tool call in plain words, the command, and what came back](docs/screenshots/explained/lookups.jpg)

SubQ has real tools: bash, reading and writing files, the web, and your MCP servers, with log's 400-odd tools among them. Every call shows up in plain words ("Searching your messages for your side projects"), with the command it ran and what came back.

### Where the time went

![The timing trace: getting ready, thinking with its lookups, writing, the voices](docs/screenshots/explained/timing.jpg)

Every turn ends with its own trace. It covers getting ready (the local model, the message search), each round of thinking with the lookups it asked for, writing the lines, and each voice as it became ready, with the speaker's portrait. SubQ's steps carry its mark, the local model's a cube.

### While it runs

![A turn running: who stepped forward, and what it's doing right now](docs/screenshots/explained/thinking.jpg)

While a turn runs, the painting shifts to the chosen speakers' portraits with a thermogram tint and a glow that follows the voice. The column says who stepped forward and what's happening right now, in seconds. The meter under the input shows how much context goes to SubQ, and how far it is from compaction.

### Your options

![Options: two plain lines, a white check and a red check](docs/screenshots/explained/options.jpg)

After each turn you get options, as in the game: plain lines, **white checks** (you can try again later) and **red checks** (one shot), each with its skill and difficulty. Or you can say something yourself.

### Your character

![The character sheet: 24 skills across Intellect, Psyche, Physique and Motorics](docs/screenshots/explained/character.jpg)

The character sheet: four attributes, 24 skills, levels read from your messages, and experience earned from passive checks. You can also turn any skill up or down to set how often it speaks.

### The Thought Cabinet

![The Thought Cabinet: the game's thoughts, with their pictures, and how much each one speaks](docs/screenshots/explained/cabinet.jpg)

All 53 of the game's thoughts, found in what you've said. Internalise them and they colour what the skills tell you. Each one has a weight for how much it speaks.

### Settings

![Settings: sound, ambience, effects, and restarting the thread](docs/screenshots/explained/settings.jpg)

Settings also shows how the game reads your life (log on this computer, or signed in), and has an **Environment** section for what's in `.env.local`: your SubQ and Hugging Face keys, the voices, the tools, your name and your handles. Keys only ever show as set or not set; it only works on the computer DiscoKit runs on.

![Settings › Environment: keys as set or not set, the voices and tools, your name and handles](docs/screenshots/onboarding/environment.png)

---

### The voices run the talk

The opening lines are written together, then the floor is open. Each voice is an agent of its own, on [pi](https://github.com/earendil-works/pi)'s agent library, with the game's tools: it hears what was just said and decides for itself whether to come back in, who to answer and how long to go on. The one that needs it most speaks, the rest hear that, and it goes round again until nobody has more to say.

A voice can also go off and do something first: read your messages, open a database, search the web. The others talk on, it's told what they say, and it comes back with what it found. Each trip shows in the talk with the voice's face; open it to see what it ran and what came back. Any voice can look; only one the turn gave a job to can change anything, one change at a time, and a message is only ever drafted until you say to send it. Ask them what you should do and each one stands for a different thing, they fight it out, and the one the others give it to has the last word.

[engine/agents/](engine/agents) (a voice, SubQ behind it, the shared tools), [engine/game/turn/room.ts](engine/game/turn/room.ts) and [floor.ts](engine/game/turn/floor.ts), [engine/prompt/floor.ts](engine/prompt/floor.ts). The turn's timing shows who went where and what it took.

### It changes itself

Ask for something about DiscoKit to be different (how the voices talk, what the page looks like, what it can do) and it edits its own code during the turn, then calls its `reload` tool. That runs the typechecks and tests first; a change that fails goes back to be fixed, and nothing restarts on it. Once you've heard the turn, the whole process stops and starts again (about 8 seconds), the page says **DiscoKit has Reloaded** with a sound and what changed, and the voice the change touched most says something about it. For your next two messages every voice knows what's different about it.

Anything else on this computer that edits the code can ask for the same: `POST /api/reload` with `{ title, changes, voice, line }` and the game's own `Origin`. It works under `npm --prefix web run dev` ([engine/reload/](engine/reload), [web/src/server/reload.ts](web/src/server/reload.ts)).

### On your phone

<p>
<img src="docs/screenshots/phone/game.jpg" width="24%" alt="The voices and your options on a phone">
<img src="docs/screenshots/phone/odds.jpg" width="24%" alt="A check's card: the skill, the odds, the rule">
<img src="docs/screenshots/phone/character.jpg" width="24%" alt="The character sheet">
<img src="docs/screenshots/phone/cabinet.jpg" width="24%" alt="The Thought Cabinet">
<img src="docs/screenshots/phone/journal.jpg" width="24%" alt="The journal">
<img src="docs/screenshots/phone/threads.jpg" width="24%" alt="Your threads">
<img src="docs/screenshots/phone/settings.jpg" width="24%" alt="Settings">
<img src="docs/screenshots/phone/tour.jpg" width="24%" alt="The tour">
</p>

It all runs on your computer; the phone is only a screen. Put both on the same Wi-Fi, open Settings, Your phone, **Show the code**, and scan it. The code works once, for ten minutes, and signs that phone in. Without it, nobody else on the Wi-Fi can see anything, and the connection is encrypted. The game itself (port 3000) answers only this computer. Your keys can't be read or changed from a phone ([web/src/server/phone.ts](web/src/server/phone.ts)).

## Running it

You need:

- **Node 23.6+** (it runs the TypeScript directly) and **ffmpeg**.
- **[log](https://log.listeningkit.com)**, with your conversations in `~/.logCli/log.db`.
- **A SubQ API key** (`SUBQ_API_KEY`).
- **Kyutai Pocket TTS** for the voices: `uv tool install pocket-tts --with "tokenizers<1"`, plus a Hugging Face read token (`HF_TOKEN`) after accepting the model's terms. Voice cloning needs it.

```sh
cp .env.example .env.local     # or set them later in Settings › Environment
npm install
npm --prefix web install
node scripts/pocketServe.ts   # the local voice server, on :8765 (the game starts it with a turn; it stops after 5 idle minutes)
npm --prefix web run dev       # the game, on http://localhost:3000
```

Your threads, saved audio and Thought Cabinet live in `data/life.db`. Keys stay in `.env.local`. Both are gitignored.

## What's where

Everything is TypeScript. `npm run typecheck` checks the engine, the scripts, the Vite game and the web app.

| | |
|---|---|
| `engine/game/` | The game: `createLifeGame`, the turn (`turn/`: speakers, think, write, voices, options, thoughts), ranking, checks, the character, the Thought Cabinet, compaction |
| `engine/game/store/` | `data/life.db`: threads, their lines and the cabinet |
| `engine/prompt/` | What the writer is told: the cached prefix, each turn's brief, the thinking pass, the house style |
| `engine/subq/` | SubQ Savant: the key, pacing under the rate limit, the call, the tool loop, parsing the reply |
| `engine/reload/` | DiscoKit changing itself: the checks before a restart, and the note the new process reads |
| `engine/voice/` | The voices: Pocket TTS cloning, queueing in order, mastering (and Inworld) |
| `engine/tools/` | SubQ's tools (bash, files, the web, treg), and the bridge to your MCP servers |
| `data/music/` | Your music: drop songs in and they play in the background, one after another (kept out of git) |
| `engine/cast/`, `engine/life/` | The game's lines from `disco.db`; your conversations from `log.db` |
| `engine/embed/`, `engine/search/`, `engine/stats/` | The local MiniLM embeddings, log's search, your skill levels |
| `engine/types/`, `engine/constants/`, `engine/utils/` | Shared types, fixed tables and patterns, small helpers |
| `engine/config/` | Who's playing, from `.env.local`: your name and handles never live in the code |
| `engine/vite/` | The Vite dev server's routes, for the older game in `discoelysiumgame/` |
| `discoelysiumgame/src/` | The older Vite game's pages, effects and audio; its folder also holds the art and data the web app serves |
| `data/skillCards.json` | Who each skill is: its ability, triggers, flaw, how it succeeds and fails |
| `web/` | The Next.js game: the column, the painting (a WebGL shader), the panels |
| `scripts/` | Building the character page, the skill cards and clips, the voice server, `screenshots.ts` (these screenshots, from demo content) and `explainScreenshots.ts` (their logo and captions) |

## Credits

*Disco Elysium* and its art, voices and writing belong to ZA/UM. DiscoKit is a fan project for personal use. It began as a fork of [kciurleo's Disco Elysium Inkjs template](https://github.com/kciurleo/discoelysiumink).

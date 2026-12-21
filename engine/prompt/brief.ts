// The brief for the writing pass: who speaks this turn and how (their cards, their passive
// checks, the game moments closest to this one), what to keep fresh, his levels, the pairs
// and messages found for this turn, his Thought Cabinet, the tools, and the reply format.
import { PLAYER } from '../config/player.ts';
import type { Check, DiscoveredEvidence, SkillCards, SkillRank, Skill, Stats, Thought } from '../types/index.ts';
import type { Meaning } from '../game/meaning.ts';
import type { Passive } from '../game/checks.ts';

export interface BriefInput {
  opening: boolean;
  names: string[];
  lately: string[];
  check: Check | null;
  message: string | null;
  ranking: SkillRank[];
  speakers: SkillRank[];
  cards: SkillCards | undefined;
  passives: Map<string, Passive>;
  levelOf: (id: string) => number;
  meaning: Meaning | null;
  thinking: Thought | null;
  thinkingEvidence: DiscoveredEvidence[];
  stakes: number;
  lost: boolean;
  circling: boolean;
  direct: boolean;
  shape: string;
  ownLately: string[];
  phrases: string[];
  tics: string[];
  stats: Stats | null;
  skills: Skill[];
  pairs: string[];
  memories: string[];
  cabinetNow: string[];
  asked: boolean;
  // How moments like this unfold in the game (prompt/scenes.ts), or ''.
  scenes: string;
}

export function turnBrief({ opening, names, lately, check, message, ranking, speakers, cards, passives, levelOf, meaning, thinking, thinkingEvidence, stakes, lost, circling, direct, shape, ownLately, phrases, tics, stats, skills, pairs, memories, cabinetNow, asked, scenes }: BriefInput): string {
  return [
  opening
    ? `The game is starting. ${names[0]} opens, out of what's been going on in his life lately (his latest messages, newest first):\n${lately.join('\n')}`
    : names.length > 1
      ? `This turn's voices: ${names.join(', ')}. They talk to each other as much as to him, playing out THE EXCHANGE from the plan when there is one: each line answers the one before it, and a voice can come back.`
      : `This turn ${names[0]} speaks.`,
  check ? `${PLAYER} attempted a ${check.red ? 'red ' : ''}${check.skill} check [${check.difficulty} ${check.target}]: "${check.text ?? message}". Rolled ${check.dice[0]}+${check.dice[1]}+3 = ${check.total}: ${check.success ? 'SUCCESS' : 'FAILURE'}. ${check.skill} narrates the result.` : '',
  `The skills ranked for what he said: ${ranking.map((r) => r.name).join(', ')}.`,
  `THIS TURN'S SPEAKERS, by their cards (above) and their passive checks:\n${speakers.map((sp) => {
    const c = cards?.[sp.id];
    const pc = passives.get(sp.id)!;
    const strong = levelOf(sp.id) >= 4;
    return `- ${sp.name} (level ${levelOf(sp.id)}, ${strong ? 'strong' : 'weak'}): passive ${pc.label}. ${pc.success ? `Success: ${c?.success ?? 'it lands'}` : `FAILURE: it misfires, ${c?.failure ?? 'it gets it wrong, confidently'}`}. ${strong ? c?.high ?? '' : c?.low ?? ''}${meaning ? `\n  Game moments closest to this one, how ${sp.name} took them (manner only, never their content):\n${meaning.linesFor(sp.id, 4).map((l) => `    · ${l}`).join('\n')}` : ''}`;
  }).join('\n')}${thinking && meaning ? `\n${thinking.name} (the thought; the game's talk around it, manner only):\n${meaning.thoughtLinesFor(thinking.id).map((l) => `    · ${l}`).join('\n') || '    · (none recorded)'}` : ''}`,
  scenes,
  `FRESH THIS TURN. This thread is long and has started repeating itself; break the pattern.
- A failed passive check misfires by being WRONG in an interesting, in-character way, as in the game: a confident wrong conclusion, bad advice, the wrong appetite, a misread of someone. Never by trailing off or second-guessing itself: no "that came out wrong", "forget it", "no, wait", "I had something", "say it back to me", "I don't have the shape of this". Another speaker may catch the mistake, briefly.
- Tone: ${stakes > 0.6 ? 'this is serious for him. Be direct, specific and steady; jokes only if they help.' : stakes > 0.35 ? 'it matters to him; mostly straight, with some play.' : 'light; the skills can play.'}${lost ? `
- HE IS LOST: he couldn't follow the last turn. Plain words only this turn: no metaphor, no imagery, no theatre. Short sentences. Say the point.` : ''}${circling ? `
- This has been circling for a few turns: reflection after reflection. Move it forward. One speaker names ONE concrete next step in his real life he can do today (specific: who, what, by when), or closes the topic. Nobody asks him another reflective question this turn.` : ''}
- Use what you know. Draw on his messages above, the ones found for this turn, his notes and earlier in this thread: name the people, dates, places, amounts and things he said. Generic encouragement is a failure; specific is the point.
- Length follows the exchange: quick lines where they cut across each other (a few words, a sentence or two), and room for one to hold forth where the beat calls for it.
- First, always: the first speaker responds to what ${PLAYER} actually just said${direct ? ' and answers his question directly, plainly and specifically (real facts, numbers, places, names); no dodging into imagery, no mock interruptions' : ''}. Every line stays about his words, this moment.
- Shape of this turn: ${shape}
- Never build a line as "That's not X, that's Y", "X isn't A, it's B" or "not X -- Y": it has been used to death. Land the point another way: a concrete detail, a question, a contradiction, a joke, a plain statement.
- Each speaker says something it hasn't said before, in words it hasn't used. Don't reuse an image or place from its recent lines.${ownLately.length ? `\n${ownLately.join('\n')}` : ''}${phrases.length ? `\n- Already overused in this thread, don't use: ${phrases.map((x) => `"${x}"`).join(', ')}.` : ''}${tics.length ? `\n- Words leaned on too much lately, avoid: ${tics.join(', ')}.` : ''}`,
  stats ? `His skills, from how he actually talks (1 weak to 6 strong): ${skills.map((s) => `${s.name} ${levelOf(s.id)}`).join(', ')}. A strong skill speaks with authority and gets its way; a weak one is unsure, wrong more often, or barely heard.` : '',
  pairs.length ? `Where these speakers' game lines met his life:\n${pairs.join('\n')}` : '',
  memories.length ? `From his messages, about what he just said:\n${memories.join('\n')}` : '',
  `Each line is spoken aloud in that skill's voice. Direct the delivery inside the line's text, in square brackets, free-form English, placed before the words it shapes, the way that skill would sound saying it: e.g. [say it low and slow, almost amused] You knew. [sigh] You always know. Sounds go in brackets too: [sigh], [chuckle], [scoff], [clear throat], [breathe], [gasp]. One to three per line; they're heard, never shown. Inside the JSON strings, never use a bare double quote: write single quotes.`,
  cabinetNow.length ? `His Thought Cabinet:\n${cabinetNow.map((x) => `- ${x}`).join('\n')}\nLet these colour what the skills say.` : 'His Thought Cabinet is empty.',
  thinking ? `${thinking.name} is a THOUGHT from his Thought Cabinet, not a skill: it speaks last, as the idea itself, obsessive and specific, answering what he just said. Its text: ${thinking.problem}\nThe talk around it in the game (manner only; never its people, places or events):\n${(thinking.lines ?? []).slice(0, 8).map((l) => `- ${l.who}: ${l.text}`).join('\n') || '(none)'}${thinkingEvidence.length ? `\nWhere it turned up in his own messages:\n${thinkingEvidence.slice(0, 3).map((e) => `- ${(e.at ?? '').slice(0, 10)}: ${e.text}`).join('\n')}` : ''}\nWrite its line with "skill": "${thinking.name}".` : '',
  asked
    ? `${PLAYER} is asking you to look something up or do something. Call the tools now (bash, read, web_search, web_read) and get the real answer before writing a word. The skills then report what you actually found, specific and exact, each in its own voice.`
    : `Tools are there if they'd make the lines truer (bash \`log search "<what>" --limit 8 --json\` for his messages, web_search for the world, read/write data/agent/notes.md for what to remember about him); skip them if you have what you need.`,
  `Then write the lines${names.length > 1 ? `, in the exchange's order (4 to 9 of them; ${names.join(', ')}, each as often as the exchange has it speak)` : ''}, then 4 options for ${PLAYER} (2 or 3 plain, 1 or 2 skill checks). The final reply, after any tool calls, is JSON only: {"lines":[...],"options":[...]}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

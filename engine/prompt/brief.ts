// The brief for the writing pass: who speaks this turn and how (their cards, their passive
// checks, the game moments closest to this one), what to keep fresh, his levels, the pairs
// and messages found for this turn, his Thought Cabinet, the tools, and the reply format.
import { PLAYER } from '../config/player.ts';
import type { Check, DiscoveredEvidence, SkillCards, SkillRank, Skill, Stats, Thought } from '../types/index.ts';
import type { Meaning } from '../game/meaning.ts';
import type { Passive } from '../game/checks.ts';
import type { Tone } from './delivery.ts';
import { gambleAt } from '../game/outcomes.ts';
import { A_BIT_OFF } from './floor.ts';

export interface BriefInput {
  opening: boolean;
  names: string[];
  lately: string[];
  check: Check | null;
  // This roll took the last of his health or morale.
  spent?: 'health' | 'morale' | null;
  message: string | null;
  ranking: SkillRank[];
  speakers: SkillRank[];
  cards: SkillCards | undefined;
  passives: Map<string, Passive>;
  levelOf: (id: string) => number;
  meaning: Meaning | null;
  thinking: Thought | null;
  thinkingEvidence: DiscoveredEvidence[];
  lost: boolean;
  circling: boolean;
  direct: boolean;
  // How this turn is played (prompt/delivery.ts): its tone, and how many lines.
  tone: Tone;
  lines: string;
  ownLately: string[];
  phrases: string[];
  tics: string[];
  stats: Stats | null;
  // Skills he's raised since the last turn.
  raised?: { name: string; from: number; to: number }[];
  skills: Skill[];
  pairs: string[];
  memories: string[];
  cabinetNow: string[];
  asked: boolean;
  // The thinking pass has done the looking up, and it's all in the plan.
  planned?: boolean;
  // What was said out loud while it did (tools/tell.ts).
  told?: { who: string; text: string }[];
  // How moments like this unfold in the game (prompt/scenes.ts), or ''.
  scenes: string;
  // What he's done here that could move a check's odds (game/marks.ts), or ''.
  marks?: string;
  // The transcript behind each voice speaking, dated (prompt/past.ts), or ''.
  past?: string;
}

export function turnBrief({ opening, names, lately, check, spent = null, message, ranking, speakers, cards, passives, levelOf, meaning, thinking, thinkingEvidence, lost, circling, direct, tone, lines, ownLately, phrases, tics, stats, raised = [], skills, pairs, memories, cabinetNow, asked, scenes, marks = '', past = '', planned = false, told = [] }: BriefInput): string {
  return [
  opening
    ? `The game is starting. ${names[0]} opens, out of what's been going on in his life lately (his latest messages, newest first):\n${lately.join('\n')}`
    : names.length > 1
      ? `This turn's voices: ${names.join(', ')}. They talk to each other as much as to him, playing out THE EXCHANGE from the plan when there is one: each line answers the one before it, and a voice can come back.`
      : `This turn ${names[0]} speaks.`,
  check ? `${PLAYER} attempted a ${check.red ? 'red ' : ''}${check.skill} check [${check.difficulty} ${check.target}]: "${check.text ?? message}". Rolled ${check.dice[0]}+${check.dice[1]}+${check.level} (his level) = ${check.total}: ${check.success ? 'SUCCESS' : 'FAILURE'}.${check.odds?.length ? ` It was ${check.odds.map((o) => `${o.shift < 0 ? 'easier' : 'harder'} for this: ${o.why}`).join('; ')}.` : ''} ${check.skill} narrates the result. ${check.success ? 'It worked, and something moves because of it: say what it gets him.' : `It did not work, and it cost him (${check.effect ?? 'a point'}): say plainly what it cost or what stays shut. A failure is a real outcome, never quietly turned into a win.`}${spent ? ` That was the last of his ${spent}: ${spent === 'morale' ? 'Volition' : 'Endurance'} steadies him, warmly and plainly, and he's back on his feet by the end of the turn.` : ''}` : '',
  `The skills ranked for what he said: ${ranking.map((r) => r.name).join(', ')}.`,
  `THIS TURN'S SPEAKERS, by their cards (above) and their passive checks:\n${speakers.map((sp) => {
    const c = cards?.[sp.id];
    const pc = passives.get(sp.id)!;
    const strong = levelOf(sp.id) >= 4;
    return `- ${sp.name} (level ${levelOf(sp.id)}, ${strong ? 'strong' : 'weak'}): passive ${pc.label}. ${pc.success ? `Success: ${c?.success ?? 'it lands'}` : `FAILURE: it misfires, ${c?.failure ?? 'it gets it wrong, confidently'}`}. ${strong ? c?.high ?? '' : c?.low ?? ''}${meaning ? `\n  Game moments closest to this one, how ${sp.name} took them (manner only, never their content):\n${meaning.linesFor(sp.id, 4).map((l) => `    · ${l}`).join('\n')}` : ''}`;
  }).join('\n')}${thinking && meaning ? `\n${thinking.name} (the thought; the game's talk around it, manner only):\n${meaning.thoughtLinesFor(thinking.id).map((l) => `    · ${l}`).join('\n') || '    · (none recorded)'}` : ''}`,
  scenes,
  `FRESH THIS TURN. This thread is long and has started repeating itself; break the pattern.
- A failed passive check misfires by being A BIT OFF in an interesting, in-character way, and sure of it: ${A_BIT_OFF}. Never by trailing off or second-guessing itself: no "that came out wrong", "forget it", "no, wait", "I had something", "say it back to me", "I don't have the shape of this". Another speaker may catch the mistake, briefly.
- Tone: ${tone === 'quiet' ? 'this one hurts. Plain, steady and brief.' : 'the skills are playing: they want things, they bicker, they get it wrong.'}${lost ? `
- HE IS LOST: he couldn't follow the last turn. Plain words only this turn: no metaphor, no imagery, no theatre. Short sentences. Say the point.` : ''}${circling ? `
- This has been circling for a few turns: reflection after reflection. Break out of it: somebody is sick of the subject and says so, or drags in something else from his life entirely. Nobody asks him another reflective question this turn, and nobody gives him homework.` : ''}
- Use what you know. Draw on his messages above, the ones found for this turn, his notes and earlier in this thread: the right name, the odd object, the word he actually typed. Generic encouragement is a failure. So is a list of evidence: pick the one detail that does the work.
- First, always: the first speaker responds to what ${PLAYER} actually just said${direct ? ' and answers his question directly, plainly and specifically; no dodging into imagery' : ''}. Every line stays about his words, this moment.
- Never build a line as "That's not X, that's Y", "X isn't A, it's B" or "not X -- Y": it has been used to death. Land the point another way: a concrete detail, a question, a contradiction, a joke, a plain statement.
- Each speaker says something it hasn't said before, in words it hasn't used. Don't reuse an image or place from its recent lines.${ownLately.length ? `\n${ownLately.join('\n')}` : ''}${phrases.length ? `\n- Already overused in this thread, don't use: ${phrases.map((x) => `"${x}"`).join(', ')}.` : ''}${tics.length ? `\n- Words leaned on too much lately, avoid: ${tics.join(', ')}.` : ''}`,
  stats ? `His skills' levels (1 or 2 weak, 4 and up strong): ${skills.map((s) => `${s.name} ${levelOf(s.id)}`).join(', ')}. A strong skill speaks with authority and gets its way; a weak one is unsure, wrong more often, or barely heard.` : '',
  raised.length ? `HE JUST RAISED: ${raised.map((r) => `${r.name} from ${r.from} to ${r.to}`).join(', ')}. Let it be heard once this turn, in a few words inside a line that is about what he said: a raised skill that speaks is surer than it was and knows it; if none of them speaks, another notices. No numbers, no fanfare, no line that is only about it.` : '',
  pairs.length ? `Where these speakers' game lines met his life:\n${pairs.join('\n')}` : '',
  memories.length ? `From his messages, about what he just said:\n${memories.join('\n')}` : '',
  `Each line is spoken aloud in that skill's voice. Direct the delivery inside the line's text, in square brackets, free-form English, placed before the words it shapes, the way that skill would sound saying it: e.g. [say it low and slow, almost amused] You knew. [sigh] You always know. Sounds go in brackets too: [sigh], [chuckle], [scoff], [clear throat], [breathe], [gasp]. One per line, two on a long one; they're heard, never shown. Inside the JSON strings, never use a bare double quote: write single quotes.`,
  cabinetNow.length ? `His Thought Cabinet:\n${cabinetNow.map((x) => `- ${x}`).join('\n')}\nLet these colour what the skills say.` : 'His Thought Cabinet is empty.',
  thinking ? `${thinking.name} is a THOUGHT from his Thought Cabinet, not a skill: it speaks last, as the idea itself, obsessive and specific, answering what he just said. Its text: ${thinking.problem}\nThe talk around it in the game (manner only; never its people, places or events):\n${(thinking.lines ?? []).slice(0, 8).map((l) => `- ${l.who}: ${l.text}`).join('\n') || '(none)'}${thinkingEvidence.length ? `\nWhere it turned up in his own messages:\n${thinkingEvidence.slice(0, 3).map((e) => `- ${(e.at ?? '').slice(0, 10)}: ${e.text}`).join('\n')}` : ''}\nWrite its line with "skill": "${thinking.name}".` : '',
  marks,
  past,
  told.length ? `SAID OUT LOUD WHILE THE WORK WAS BEING DONE, so he and the voices have heard it. Go on from it, don't say it again:\n${told.map((t) => `- ${t.who}: ${t.text}`).join('\n')}` : '',
  planned ? '' : asked
    ? `${PLAYER} is asking you to look something up or do something. Call the tools now (bash, read, web_search, web_read) and get the real answer before writing a word. The skills then report what you actually found, specific and exact, each in its own voice.`
    : `Tools are there if they'd make the lines truer (bash \`log search "<what>" --limit 8 --json\` for his messages, web_search for the world, read/write data/agent/notes.md for what to remember about him); skip them if you have what you need.`,
  `Then write the lines${names.length > 1 ? `, in the exchange's order (${lines} of them; ${names.join(', ')}, each as often as the exchange has it speak)` : ''}, then ${PLAYER}'s 5 options, as HIS REPLIES says below: none a rewording of another or of something he already picked. ${check ? (check.success ? 'At least one takes up what the check just opened.' : 'At least one deals with the failure; never offer that same check again, it comes back by itself.') : ''} The check uses the skill it would really take, and its difficulty is set by how hard it is for HIM: a real gamble is ${[1, 3, 5, 6].map((l) => `${gambleAt(l)} at level ${l}`).join(', ')}. Make it that hard more often than not. If it's a move he couldn't take back, "red": true. The final reply, after any tool calls, is JSON only: {"lines":[...],"options":[...],"thought":null}, with a thought's id in "thought" when what he said clearly fits one from THE THOUGHT CABINET that he doesn't hold.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

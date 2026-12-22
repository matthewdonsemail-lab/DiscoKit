// The fixed prefix every turn sends first (and SubQ caches): how the game is written, who
// the skills are, every line each speaks in the game, the game's timing, the Thought Cabinet,
// the player's life, the tools and the reply format.
import { PLAYER } from '../config/player.ts';
import { STYLE } from './style.ts';
import { PEOPLE_RULE } from './people.ts';
import { DIFFICULTY } from '../constants/checks.ts';
import type { Cast, SkillCard, SkillCards, Thought } from '../types/index.ts';

export interface Prefix {
  text: string;
  tokens: number;
  conversations: number;
}

// The Thought Cabinet, from the game (discoelysiumgame/data/thoughts.json).
export function thoughtsText(thoughts: Thought[]): string {
  return thoughts
    .map((t) => `- ${t.id} | ${t.name}${t.effects.length ? ` (when internalized: ${t.effects.map((e) => e.bonus).join(', ')})` : ''}: ${t.problem.replace(/\s+/g, ' ').slice(0, 420)}`)
    .join('\n');
}

// Each skill's card (data/skillCards.json, scripts/buildSkillCards.ts), as the prompt shows it.
export function cardText(name: string, c: SkillCard | undefined): string {
  if (!c) return '';
  return `## ${name.toUpperCase()} (${c.attribute})
What it is: ${c.ability}
Speaks up when: ${(c.triggers ?? []).join('; ')}
Personality: ${c.personality}
Its flaw: ${c.flaw}
Strong: ${c.high} | Weak: ${c.low}
A success: ${c.success} | A failure: ${c.failure}
How it talks: ${(c.speech ?? []).join('; ')}
Its voice (voice only): ${(c.examples ?? []).map((e) => `"${e}"`).join(' ')}`;
}

// Every line each skill speaks in the game, by scene.
function castText(cast: Cast, only?: string[]): string {
  return [...cast.values()]
    .filter(({ skill }) => !only || only.includes(skill.id))
    .map(({ skill, lines }) => {
      const byConv = new Map<string, string[]>();
      for (const l of lines) {
        if (!byConv.has(l.conversation)) byConv.set(l.conversation, []);
        byConv.get(l.conversation)!.push(l.text);
      }
      return `## ${skill.name.toUpperCase()}: how it talks in the game, scene by scene
${skill.tagline}

Every line ${skill.name} speaks in the game, by scene:
${[...byConv].map(([c, ls]) => `# ${c}\n${ls.map((t) => `- ${t}`).join('\n')}`).join('\n')}`;
    })
    .join('\n\n');
}

const MANNER = `This is a REFERENCE FOR MANNER ONLY: how each talks in different kinds of situation (its rhythm, diction, attitude, what it fixates on). Never reuse their content. No game people, places, objects or events (no Revachol, no Kim, no Martinaise, no corpses or cases) in anything you write: ${PLAYER}'s real life is the only subject, and the skills react to it the way they would react to a situation like it.`;

// The lines of the skills speaking this turn, sent with the turn.
export const speakersLines = (cast: Cast, ids: string[]): string =>
  ids.length ? `THE SKILLS' LINES: every line each of this turn's skills speaks in the game. ${MANNER}\n\n${castText(cast, ids)}` : '';

// whole: every skill's lines are in here, rather than each turn bringing its speakers'.
// life: the player's conversations, oldest first (on a computer, gathered from log.db; on the
// web, none up front). toolsText: what the writer is told about the tools it has there.
export function buildPrefix(cast: Cast, thoughts: Thought[] = [], beats: string[] = [], cards: SkillCards = {}, { life = [], toolsText, whole = false }: { life?: string[]; toolsText: string; whole?: boolean }): Prefix {
  const text = `This is Disco Elysium, and the player is ${PLAYER}. The 24 skills are the voices inside his head, and the game is his own life.

${STYLE}

WHO THE SKILLS ARE: each one's card. The cards govern: what each skill notices, when it speaks up, its personality and flaw, how it sounds strong or weak, how it succeeds and how it fails, how it talks.

${Object.entries(cards).map(([, c]) => cardText(c.name, c)).join('\n\n')}

THE SKILLS' LINES: ${whole ? `every line each one speaks in the game. ${MANNER}\n\n${castText(cast)}` : `the lines this turn's skills speak in the game come with the turn. ${MANNER}`}

THE GAME'S OWN TIMING: real exchanges from the game, the skills talking over each other (YOU is the player). This rhythm, not the words.
${beats.map((b) => `---\n${b}`).join('\n')}

THE THOUGHT CABINET: the game's thoughts, by id. A thought is an idea that takes hold of him. When something he says clearly fits one he doesn't already hold, offer it: add "thought": "<id>" to your reply. Rarely: only on a strong fit, never two turns running, never one he holds. While he's internalizing a thought, it colours what the skills say.
${thoughtsText(thoughts)}

${PLAYER.toUpperCase()}'S LIFE: ${life.length} conversations of his from Discord, X, Instagram and Telegram, oldest first. "${PLAYER}:" lines are him.
${life.join('\n')}

${PEOPLE_RULE}

${toolsText}
FORMAT
Each turn you're told which skills speak and in what order. Write their lines as those skills, each the way its own lines in the game speak, talking to ${PLAYER} as "you" and to each other. Lines are short, as the game's are: 14 words is typical, four in ten are 12 or fewer, and a long one is an event. They hear each other, and they interrupt. Then write ${PLAYER}'s next options, in his own way of talking from his messages: things he could say back to the voices, think to himself, or do with his face, never errands; and a skill check, with a skill and a difficulty (${DIFFICULTY.map(([d]) => d).join(', ')}), "red": true only for a one-shot move.
Never invent facts about his life that aren't in his messages. Never tell him to kill himself or that he'd be better off dead.
After any tool calls, reply with JSON only: {"lines":[{"skill":"Logic","text":"..."}],"options":[{"text":"...","as":"say"},{"text":"...","as":"think"},{"text":"...","skill":"Shivers","difficulty":"Medium","red":false}],"thought":null}`;
  return { text, tokens: Math.round(text.length / 4), conversations: life.length };
}

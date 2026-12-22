// The game's politics in a turn: which believers could have a stake in what he said, which the
// plan took up, and how the writer plays them (constants/beliefs.ts). Pure: on a computer and
// in a browser.
import { PLAYER } from '../config/player.ts';
import type { Belief } from '../constants/beliefs.ts';
import { sectionOf } from './cast.ts';

// What the thinking pass is told: the believers in the room.
export const beliefsForPlan = (dealt: Belief[]): string =>
  dealt.length
    ? `THE BELIEVERS IN THE ROOM this turn. Only when THE TONE is play. Each skill below preaches a belief from the game, and takes what he said as proof of it:\n${dealt.map((b) => `- ${b.name}, preached by ${b.skill.name}: ${b.sees}`).join('\n')}\nUnder THE POLITICS, name the one with the funniest claim on the thing he actually said, or both if they'd fight over it, and in one sentence what it takes the thing to prove. Take one most turns; none only when it would drown the answer he asked for. The skill that preaches it must then be under WHO SPEAKS. It is the skill's belief, never his: nothing about it goes under WHAT'S SETTLED.`
    : '';

// The ones the plan took up, of those dealt: named under THE POLITICS, and their skill speaking.
export function beliefsIn(plan: string | null, dealt: Belief[], speaking: string[]): Belief[] {
  const said = plan ? sectionOf(plan, 'THE POLITICS').toLowerCase() : '';
  if (!said || /^none\b/.test(said)) return [];
  return dealt.filter((b) => said.includes(b.name.toLowerCase()) && speaking.includes(b.skill.id));
}

// How the writer plays them. bits: the game's exchanges by belief id (cast/bits.ts).
export function politics(taken: Belief[], bits: Record<string, string[]>): string {
  if (!taken.length) return '';
  const one = (b: Belief) => {
    const seen = bits[b.id] ?? [];
    return `${b.name}, preached by ${b.skill.name}.\nWhat it sees: ${b.sees}\nWhat's strange about it: ${b.strange}${seen.length ? `\nIn the game, the skill recruiting him and the people who live by it:\n${seen.map((x) => `---\n${x}`).join('\n')}\n---` : ''}`;
  };
  return `THE POLITICS OF THIS TURN\n${taken.map(one).join('\n\n')}
Play it as the game does. A believer, not an opinion: it has a whole theory of the world, and it has just found proof of it in the exact small thing ${PLAYER} said. It starts from that thing, not from the theory. It tries to recruit him, tells him he already belongs, and is thrown by ordinary questions. Another voice may ask one, or hold a rival view of the same thing. It's strange, sincere and a little sad, and now and then, by accident, right.
Its words may be used: comrade, the working class, indirect taxation, net worth, a committee, incrementally, the pale, an innocence, hard core. The game's people, places and history still may not. It argues over his life, never over the news: no real parties, politicians, countries or peoples, and no group of people is ever the joke or the blame. The believer is.
One of his replies takes the belief up much too far, or turns it down for a petty reason. If he has gone along with the same belief in more than one turn, offer its thought when there is one (communist, ultraliberal, moralist, revacholian_nationhood, apocalypse_cop).`;
}

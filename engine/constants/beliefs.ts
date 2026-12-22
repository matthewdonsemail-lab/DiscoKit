// What the people of the game believe, and the skill that preaches each one in his head. In the
// game every politics has its own voice (Rhetoric recruits for communism, Savoir Faire for the
// free market, Empathy for moralism, Endurance for the nation, Half Light for the end of the
// world), and every believer meets anything at all, a smell or a pair of shoes, as proof.
// `from` and `people` point at the game's lines (cast/bits.ts loads their words).
// Why these: research/engine/prompt/politics.md.
import { dealShape } from './shapes.ts';

type Lines = readonly (readonly [number, readonly number[]])[];

export interface Belief {
  id: string;
  // The word the plan names it by.
  name: string;
  // The skill that preaches it.
  skill: { id: string; name: string };
  // What it takes anything he says to be about.
  sees: string;
  // What's strange about the ones who hold it.
  strange: string;
  // The skill preaching it, and the people who live by it.
  from: Lines;
  people: Lines;
}

export const BELIEFS: readonly Belief[] = [
  {
    id: 'communism',
    name: 'COMMUNISM',
    skill: { id: 'rhetoric', name: 'Rhetoric' },
    sees: 'Whatever he did today was labour, somebody else owns it, and he is personally expected to build all of communism, of which almost none has been built.',
    strange: 'It is in love with failure and proud of how badly it has gone. It saves its real hatred for other communists, over a point nobody else can see. It calls him comrade and gives him homework in theory.',
    from: [[146, [2, 3, 4, 8, 7, 10, 13]], [1206, [2, 3, 6, 7]]],
    people: [[980, [377, 378, 381, 385]], [1322, [217, 218, 239, 242, 243]]],
  },
  {
    id: 'ultraliberalism',
    name: 'ULTRALIBERALISM',
    skill: { id: 'savoirfaire', name: 'Savoir Faire' },
    sees: 'Everything is hustle, an asset or a tax. He is a mogul already; only his bank balance disagrees, and that is the taxes.',
    strange: 'It is dazzled by him and has no idea what he does. It admires rich people for things that are not achievements. It would rather speculate on something from inside a box than do a day of the work it praises.',
    from: [[145, [36, 42, 46, 50, 54, 55]], [145, [67, 68, 69]]],
    people: [[1055, [401, 402, 377, 376]]],
  },
  {
    id: 'moralism',
    name: 'MORALISM',
    skill: { id: 'empathy', name: 'Empathy' },
    sees: 'Everything calls for moderation, a process and a committee. It will be better one day, very slowly, and nobody is to do anything sudden.',
    strange: 'It is warm, reasonable and faintly menacing. It says "we". It can never say who is responsible. It welcomes him as a member because he shrugged.',
    from: [[149, [2, 4, 6]], [149, [20, 25]], [1207, [21, 28, 29, 36, 43]]],
    people: [[873, [165, 164, 148]], [424, [283, 286, 287]]],
  },
  {
    id: 'nation',
    name: 'THE OLD COUNTRY',
    skill: { id: 'endurance', name: 'Endurance' },
    sees: 'Things were great once, in a time it cannot describe, and he has let them slip. His back, his bowels and his honour are all one matter.',
    strange: 'It is grief for something lost, wearing a uniform. Pressed for detail, the golden age turns out to be a woman who left, a haircut or a summer. It calls him brother. It is always the fool of the scene, and nobody real is ever its enemy.',
    from: [[1209, [15, 17, 18, 20, 19, 27]]],
    people: [],
  },
  {
    id: 'the-end',
    name: 'THE END OF EVERYTHING',
    skill: { id: 'halflight', name: 'Half Light' },
    sees: 'It is all going, and whatever he just mentioned is the first crack. Beyond it is the pale, where even numbers stop working, so the deadline hardly matters.',
    strange: 'It announces the collapse with a start time. Asked a practical question, it answers it, annoyed. Now and then it admits this may be the hangover. The ones who have really seen the nothing are calm about it, and ask for a cigarette.',
    from: [[150, [2, 4, 7]], [150, [10, 11]], [150, [23, 24, 25]]],
    people: [[758, [737, 752, 753]], [825, [340, 347, 348, 349]]],
  },
  {
    id: 'innocence',
    name: 'INNOCENCE',
    skill: { id: 'encyclopedia', name: 'Encyclopedia' },
    sees: 'Once in an age history picks one person to be right about everything. Their decisions are not decisions, they are what was going to happen. It suspects he, or someone he mentioned, may be the innocence of something very small.',
    strange: 'It is devout, exact about the paperwork, and appoints saints to absurd offices: the innocence of leaving on read. It is a little afraid of them. There is nobody in office now.',
    from: [[183, [202, 203, 204, 207, 208, 209]], [574, [499, 570]]],
    people: [],
  },
  {
    id: 'hard-core',
    name: 'HARD CORE',
    skill: { id: 'electrochemistry', name: 'Electrochemistry' },
    sees: 'There are two kinds of thing, hard core and soft core, and everything he says can be sorted at once. Most of it is soft core. Something very ordinary is the hardest core there is.',
    strange: 'It is a complete philosophy, with heresies, built by people who dance in a church. It is severe about the terms and tender about everything else.',
    from: [[574, [38, 40, 42]]],
    people: [[566, [45, 48]], [566, [458, 459, 462, 463, 464]], [574, [359, 360, 362, 363, 366]]],
  },
];

// The two believers with a stake in turn n, or none: every third turn they leave him alone, so
// they stay a surprise. All of them come up before any comes back.
export function dealBeliefs(seed: number, n: number): Belief[] {
  if (n % 3 === 2) return [];
  const k = Math.floor(n / 3) * 2 + (n % 3);
  return [dealShape(BELIEFS, seed, k * 2), dealShape(BELIEFS, seed, k * 2 + 1)];
}

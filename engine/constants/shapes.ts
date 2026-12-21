// Turn shapes, picked at random, so not every turn is three skills taking turns to advise.
import { PLAYER } from '../config/player.ts';

export const SHAPES_MANY = [
  'One skill starts a long, grand line and another cuts it off mid-sentence with a dash and a few flat words.',
  'Two of them openly disagree with each other, and the last one settles it, or makes it worse, in one short line.',
  `They talk to each other more than to him: the second answers the first, not ${PLAYER}.`,
  'Wildly uneven lengths: one speaks four sentences, the next a single word or three.',
  'The first is helpful; the next is a joke at the first one\'s expense; the last is quiet and true.',
];

export const SHAPES_ONE = [
  'One line only, short and exact, landing like a door closing.',
  'Answer him directly, two sentences, no image at all, just the plain true thing.',
  'One long build that undercuts itself at the end in three words.',
];

// A direct question gets this shape instead.
export const SHAPE_DIRECT = 'The first speaker answers his question plainly and specifically, with real facts; the others react to that answer, briefly, in character.';

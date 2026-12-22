// Turn shapes: the forms the game's own skill talk takes, each with the exchanges in the
// game's script it was read from (conversation and line ids: cast/bits.ts loads their words).
// A turn is dealt one to play with and one quiet one; the thinking pass says which it is.
// Why these: research/engine/prompt/comedy.md.

export interface Shape {
  id: string;
  // How it goes, for the plan and the writer.
  how: string;
  // How many lines it runs to.
  lines: string;
  // Where the game does it: [conversation, its line ids in order].
  from: readonly (readonly [number, readonly number[]])[];
}

export const SHAPES_PLAY: readonly Shape[] = [
  {
    id: 'roll-call',
    how: 'ROLL-CALL. Something needs a name, a number or a guess, and each voice supplies its own in a few words, straight after the last, each true to its obsession. The last one ruins it, or is the only honest one.',
    lines: '4 to 7',
    from: [[149, [37, 42, 54, 39, 41, 31]], [700, [150, 158, 154, 155, 156]], [1403, [426, 435, 441, 444]], [470, [844, 845, 846, 847]]],
  },
  {
    id: 'terrible-idea',
    how: 'THE TERRIBLE IDEA. A voice proposes something plainly silly about this exact situation, with total sincerity. Nobody asks whether; they quibble over how. The sensible one only objects to a detail.',
    lines: '4 to 7',
    from: [[831, [98, 103, 102, 107]], [1238, [52, 54, 55, 84, 56, 57]], [1207, [36, 43, 74, 72, 73, 44]]],
  },
  {
    id: 'slip',
    how: 'THE SLIP. One voice lets something out it was meant to keep in. Another pounces with a word or two. A third covers for it, badly, and the cover-up is what proves it.',
    lines: '4 to 8',
    from: [[1209, [17, 18, 20, 19, 27, 28, 29]], [1257, [517, 519, 520, 522, 529, 530, 537, 524]]],
  },
  {
    id: 'wrong-thing',
    how: 'THE WRONG THING. In the middle of what matters, a voice fixates on a petty detail of it (a word he used, a name, a garment) and drags the others in. They argue about that. Someone finally remembers what this was about.',
    lines: '5 to 8',
    from: [[1223, [156, 157, 158, 285]], [1378, [92, 158]], [1193, [59, 60, 67, 75, 147]]],
  },
  {
    id: 'grand-theory',
    how: 'THE GRAND THEORY. One voice builds a magnificent case, step by proud step, out of far too little. It gets to the end and there is nothing there, or something idiotic. It does not take this well.',
    lines: '4 to 7',
    from: [[1025, [788, 761, 781, 783, 799, 770]], [507, [286, 290, 292, 293, 294, 297]]],
  },
  {
    id: 'rival-accounts',
    how: 'RIVAL ACCOUNTS. Two voices remember the same thing completely differently, one noble, one humiliating. Each is certain. It is fairly clear which one happened. Nobody settles it.',
    lines: '4 to 7',
    from: [[413, [8, 9, 10, 17, 34, 35]], [1221, [68, 72, 73, 75, 79]]],
  },
  {
    id: 'heckler',
    how: 'THE SPEECH AND THE HECKLERS. One voice makes an entrance and holds forth. The others comment from the cheap seats in two or three words. It carries on regardless.',
    lines: '5 to 9',
    from: [[1040, [14, 123, 130, 131, 129]], [1407, [354, 355, 358, 367, 380, 407]]],
  },
  {
    id: 'the-meeting',
    how: 'THE MEETING. A voice calls for order and puts something to the room. The replies are off topic, self-interested, or about something else entirely. One quiet voice, last, actually answers.',
    lines: '5 to 9',
    from: [[146, [24, 35, 36, 37, 38, 39, 40]], [768, [241, 240, 242, 243, 251, 248, 250]]],
  },
  {
    id: 'recruitment',
    how: 'THE RECRUITMENT. A voice takes him aside: he is already one of them, everyone knows it. Its proof is something trivial he did. Every answer he could give counts as a yes. Another voice asks one ordinary question and the whole cause wobbles.',
    lines: '4 to 8',
    from: [[1206, [24, 28, 45, 46]], [146, [18, 19, 23, 26, 27, 30]]],
  },
];

export const SHAPES_QUIET: readonly Shape[] = [
  {
    id: 'nearly-alone',
    how: 'NEARLY ALONE. One voice says the true thing, plainly and kindly, and takes its time over it, across two or three lines. One other adds something of its own. Then they stop. No image, no plan, no lesson.',
    lines: '3 to 4',
    from: [[1025, [783, 799, 770]]],
  },
  {
    id: 'lowered-voices',
    how: 'LOWERED VOICES. They talk about him as if he might be asleep, in low, plain lines, each a little closer to it than the last. Whoever says the actual thing says it flat. Somebody changes the subject, kindly.',
    lines: '4 to 6',
    from: [[1199, [273, 275, 437, 277, 281]]],
  },
  {
    id: 'one-dry-line',
    how: 'STRAIGHT, THEN ONE DRY LINE. Two voices take him completely seriously, in plain words, each answering the other. The third, last, says one small dry thing that lets him breathe. The joke is on the voices, never on him.',
    lines: '4 to 6',
    from: [[169, [12, 14, 16, 18]]],
  },
];

// One voice alone (the game opening, a crisis).
export const SHAPES_ONE: readonly Shape[] = [
  { id: 'one-short', how: 'One line only, short and exact.', lines: '1', from: [] },
  { id: 'one-plain', how: 'Two or three plain sentences, no image at all.', lines: '1', from: [] },
];

// The n-th shape dealt from a deck: the deck is shuffled by the seed and gone through before
// any comes back, and never the same one twice running. The same seed and n always deal the
// same one, so nothing has to be kept.
export function dealShape<T>(deck: readonly T[], seed: number, n: number): T {
  const shuffled = (round: number): T[] => {
    const out = [...deck];
    let x = (Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(round + 1, 0x85ebca6b)) >>> 0;
    for (let i = out.length - 1; i > 0; i--) {
      x = (Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
      const j = x % (i + 1);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  const round = Math.floor(n / deck.length);
  const now = shuffled(round);
  // Only the first two trade places, so in a deck of three or more the round's last one, which
  // is what the next round checks against, stays where it is.
  if (round > 0 && deck.length > 2 && shuffled(round - 1).at(-1) === now[0]) [now[0], now[1]] = [now[1]!, now[0]!];
  return now[n % deck.length]!;
}

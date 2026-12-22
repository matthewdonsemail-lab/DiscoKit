// What his replies are made of, and who they make him. In the game three in four of the
// player's lines are spoken, most of the rest are thoughts he has to himself, and hardly any
// are errands; and about a thousand of them quietly count towards somebody he's becoming (the
// sorry one, the superstar), until enough of them add up and the game says so.
// `from` points at the game's lines (cast/bits.ts loads their words).
// Why these: research/engine/prompt/choices.md.

export type Manner = 'say' | 'think' | 'act';

export interface ReplyKind {
  id: string;
  as: Manner;
  how: string;
}

export const REPLY_KINDS: readonly ReplyKind[] = [
  { id: 'answer', as: 'say', how: 'answers one voice, on the exact word it just used' },
  { id: 'ask', as: 'say', how: 'asks about the strangest thing a voice just said, as if it were normal' },
  { id: 'think', as: 'think', how: 'what he would think and never say: an excuse, a boast, a small fear' },
  { id: 'room', as: 'say', how: 'to all of them at once, the whole room: takes charge, accuses, thanks them, calls a vote' },
  { id: 'side', as: 'say', how: 'takes one voice\'s side against another, by name' },
  { id: 'daft', as: 'say', how: 'goes along with the daftest idea in the scene, completely' },
  { id: 'admit', as: 'say', how: 'the true thing underneath, small and plain, no speech' },
  { id: 'self', as: 'say', how: 'decides who he is, on far too little evidence' },
  { id: 'petty', as: 'say', how: 'refuses for a petty reason, or picks on a detail nobody else cares about' },
  { id: 'silence', as: 'act', how: 'says nothing, or does one small thing where he sits: stares, nods, laughs at the wrong moment' },
];

export const CHECK_KINDS: readonly string[] = [
  'see through a voice: what it is hiding, or why it wants this',
  'remember something of his own that is just out of reach',
  'keep a straight face, or hold his nerve, while they go at him',
  'talk the whole room into something absurd',
  'say the hard thing out loud',
  'notice what is wrong with the last thing said',
];

// Menus from the game: the line, then what the player could say to it.
export const MENUS = {
  id: 'reply-menus',
  from: [
    [980, [979, 977, 976, 975, 974, 978]],
    [151, [14, 11, 12, 10, 38, 39]],
    [183, [209, 200, 264, 239, 234]],
    [670, [301, 302, 303, 365, 304]],
    [693, [142, 131, 132, 133, 136]],
    [706, [315, 139, 62, 78]],
    [241, [15, 11, 12, 13]],
    [790, [18, 36, 177, 178, 99]],
    [1194, [246, 168, 6, 243, 15]],
    [1259, [54, 64, 65, 66]],
  ],
} as const;

// Who he can become. The id is the thought it gives him in the end.
export interface Self {
  id: string;
  name: string;
  // What he says when he's being it.
  is: string;
  // What becomes of him when it adds up.
  becomes: string;
}

export const SELVES: readonly Self[] = [
  { id: 'sorry_cop', name: 'THE SORRY ONE', is: 'apologises, takes the blame, runs himself down', becomes: 'The apology has come loose from anything he did. One voice forgives him and he misses it.' },
  { id: 'superstar_cop', name: 'THE SUPERSTAR', is: 'boasts, declares himself great, treats it all as his stage', becomes: 'They believe him. Now there are expectations, a fan and a very small amount of merchandise.' },
  { id: 'apocalypse_cop', name: 'THE DOOMSAYER', is: 'says it is all over, sees the end in small things', becomes: 'He is appointed prophet. He is asked for a date and has to give one.' },
  { id: 'boring_cop', name: 'THE REGULAR MAN', is: 'shrugs, turns down the strange, sticks to the plain facts', becomes: 'His plainness is so complete that it frightens them. Nobody that normal is safe.' },
  { id: 'art_cop', name: 'THE ARTIST', is: 'talks taste, has a vision, judges the work and not the point', becomes: 'His life is reviewed as a piece. The notice is mixed and the title is good.' },
  { id: 'honour', name: 'THE MAN OF HONOUR', is: 'keeps his word, pays back, does the decent thing at a cost', becomes: 'The code is read out to him, made only of things he really did. It costs him something at once.' },
  { id: 'the_destroyer', name: 'THE DESTROYER', is: 'tells them to get lost, breaks it, burns it down, swears at it', becomes: 'There is a list of what he has broken. The last thing on it is asking to be spared.' },
  { id: 'remote_viewer', name: 'THE SEER', is: 'goes on hunches, signs, dreams and coincidence', becomes: 'A thing he only guessed at is treated as a prophecy fulfilled, and more are due by the evening post.' },
  { id: 'communist', name: 'THE COMRADE', is: 'takes the side of the worker, wants it shared, blames the owners', becomes: 'He is made chairman. There is one other member and they have already split.' },
  { id: 'ultraliberal', name: 'THE MOGUL', is: 'talks money, deals and hustle, puts a price on it', becomes: 'His net worth is announced. It is mostly a feeling.' },
  { id: 'moralist', name: 'THE MODERATE', is: 'sees both sides, would rather not say, wants no fuss', becomes: 'A committee is formed on his behalf and reports that nothing can be done quickly.' },
  { id: 'revacholian_nationhood', name: 'THE OLD GUARD', is: 'says it was better before, wants the lost thing back', becomes: 'He is asked to describe the golden age. It is one afternoon, and somebody who was there.' },
];

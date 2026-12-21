// Scenes from the game, as the writer is shown them: how a moment like this one unfolds in
// Disco Elysium. For the shape (what's noticed first, who cuts in, how a skill gives something
// away a piece at a time, how the skills answer each other and the player, what the player is
// offered next), never the content. Pure: on a computer and in a browser.

export interface SceneLine {
  who: string;
  role: 'you' | 'skill' | 'other';
  text: string;
  // The player's choices at this point, when the game gives them some.
  choices?: string[];
}

export interface Scene {
  // The game conversation it comes from (its whole text: cast/conversation.ts).
  conv: number;
  title: string;
  // The conversation's own note on what's going on.
  situation: string;
  lines: SceneLine[];
}

// What the embedding and the word match read for a scene.
export const sceneText = (s: Scene): string => `${s.situation} ${s.lines.map((l) => `${l.who}: ${l.text}`).join(' ')}`.slice(0, 1000);

// How it unfolds, in a line: who speaks, in order, and where the player chooses.
export const sceneOutline = (s: Scene): string =>
  s.lines
    .map((l) => `${l.role === 'skill' ? l.who : l.role === 'you' ? 'you' : 'someone'}${l.choices ? ` (then a choice of ${l.choices.length})` : ''}`)
    .join(' → ');

// full: each scene's whole conversation, raw, when there is one.
export function scenesForPrompt(scenes: Scene[], full: (string | null)[] = []): string {
  if (!scenes.length) return '';
  const one = (s: Scene, i: number) =>
    `Scene ${i + 1}${s.lines.length ? '' : ' (a reference this story has been following)'}${s.situation ? `, where ${s.situation}` : ''}:\n${s.lines
      .map((l) => `  ${l.role === 'you' ? 'YOU' : l.who.toUpperCase()}${l.role === 'skill' ? ' (a skill)' : ''}: ${l.text}${l.choices ? `\n    [the player chooses between: ${l.choices.map((c) => `"${c}"`).join(' / ')}]` : ''}`)
      .join('\n')}${full[i] ? `\n\n  THE WHOLE CONVERSATION THIS COMES FROM, raw (every line in the order the game reaches it: who speaks, passive checks, white and red checks and what shifts their odds, what each line needs to be shown, what it sets, its alternates, and where it leads):\n${full[i]}` : ''}`;
  return `SCENES FROM THE GAME THAT FEEL LIKE THIS MOMENT, each with the whole conversation it comes from. Read the whole of each to see how the game paces it: what's revealed when and by whom, which skill cuts in after which line, how one discovery opens a new option, where it stops for a choice and where a check sits. Follow how they unfold, never their content (no game people, places or events): what gets noticed first, who cuts in, how a skill gives something away a piece at a time instead of all at once, how the skills answer each other and him, and how what a skill just revealed becomes something he can choose to ask next. Build this turn's lines and options with that shape.\n${scenes.map(one).join('\n\n')}`;
}

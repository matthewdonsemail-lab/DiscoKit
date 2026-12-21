// The game's skills talking to each other (cast/runs.ts), as the thinking pass is shown them:
// how each line answers the one before it, so THE EXCHANGE it plans does the same. Pure: on a
// computer and in a browser.

export interface Run {
  title: string;
  // What was said just before, that the skills are reacting to.
  lead: { who: string; text: string } | null;
  lines: { who: string; text: string }[];
}

// What the embedding and the word match read for a run.
export const runText = (r: Run): string => `${r.lead ? `${r.lead.who}: ${r.lead.text} ` : ''}${r.lines.map((l) => `${l.who}: ${l.text}`).join(' ')}`.slice(0, 1000);

export function runsForPrompt(runs: Run[]): string {
  if (!runs.length) return '';
  const one = (r: Run, i: number) =>
    `Run ${i + 1} (${r.title}):\n${r.lead ? `  [just before] ${r.lead.who.toUpperCase()}: ${r.lead.text}\n` : ''}${r.lines.map((l) => `  ${l.who.toUpperCase()}: ${l.text}`).join('\n')}`;
  return `HOW THE GAME'S SKILLS TALK TO EACH OTHER: real runs from the game where only the skills speak. Look at how each line answers the one before it: one makes a claim, another denies it and in denying proves it, a third calls it out, one gives itself away, one piles on; a skill comes back to push its point; they talk about him to each other as much as to him. For their shape only, never their content.\n${runs.map(one).join('\n\n')}`;
}

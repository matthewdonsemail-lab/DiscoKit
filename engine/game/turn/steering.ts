// What he says while a turn is still going. As pi has it (packages/agent/src/agent-loop.ts):
// his words wait for the step being taken to finish, then go in before the next one, so whoever
// is working changes course; said just as it was about to finish, it carries on instead of
// stopping. Whoever is working takes them; when nobody can, they're his next turn.

const MOST = 4000;

export interface Steering {
  // From him. false: nobody can take it now, so it's kept for his next turn.
  say(text: string): boolean;
  // Who takes it from here on (true: taken), or null once the turn is past it.
  open(takes: ((text: string) => boolean) | null): void;
}

export function createSteering(): Steering {
  let takes: ((text: string) => boolean) | null = null;
  return {
    say: (text) => {
      const said = String(text ?? '').trim().slice(0, MOST);
      return !!said && !!takes?.(said);
    },
    open: (f) => { takes = f; },
  };
}

// Told to the thinking pass with his words, whatever it was in the middle of.
export const STEERED = `He said that just now, while you were working: he has seen what you're doing and is steering it. It comes before what you were doing and before anything he said earlier that it goes against. Change course where it says so; carry on with whatever it leaves standing. If he says stop or leave it, change nothing more. First say with tell what you're doing differently. The reply at the end is still the whole reply, for everything he has said.`;

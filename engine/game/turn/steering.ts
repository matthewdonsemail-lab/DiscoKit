// What he says while a turn is still going. As pi has it (packages/agent/src/agent-loop.ts):
// his words wait for the step being taken to finish, then go in before the next one, so whoever
// is working changes course; said just as it was about to finish, it carries on instead of
// stopping. Whoever is working takes them; when nobody can, they're his next turn.

//
// The voices write far ahead of what he hears: a line takes a second to write and ten to say. So
// when he cuts in, the page says how many of the lines he'd heard, and the ones after that were
// never said (unsay). And when a page is playing them (stays), the voices stay in the room until
// he has heard them all, so he can still be answered on the last line.

const MOST = 4000;

// heard: how many of the lines he had heard, if he cut in on them.
export type Takes = (text: string, heard?: number) => boolean;

export interface Steering {
  // From him. false: nobody can take it now, so it's his next turn.
  say(text: string, heard?: number): boolean;
  // Who takes it from here on (true: taken), or null once the turn is past it.
  open(takes: Takes | null): void;
  // He'd heard only this many of the lines when he cut in. onUnsay: who takes the rest back.
  unsay(heard: number): void;
  onUnsay(f: (heard: number) => void): void;
  // It's all been heard, or he's moved on: nobody stays for him. heard: as above, and it's over now.
  leave(heard?: number): void;
  readonly stays: boolean;
  staying: boolean; // everything's written, and they're only here in case he cuts in
  readonly left: boolean; // nobody need stay any longer
  readonly over: boolean; // he has gone on to something else: stop where you are
  onOver(f: () => void): void;
}

export function createSteering({ stays = false } = {}): Steering {
  let takes: Takes | null = null;
  let back = (_heard: number): void => {};
  let ended = (): void => {};
  let left = false, over = false;
  return {
    stays,
    staying: false,
    get left() { return left; },
    get over() { return over; },
    say: (text, heard) => {
      const said = String(text ?? '').trim().slice(0, MOST);
      if (!said || over || !takes?.(said, heard)) return false;
      left = false; // there's more to hear now
      return true;
    },
    open: (f) => { takes = f; },
    unsay: (heard) => back(heard),
    onUnsay: (f) => { back = f; },
    leave: (heard) => {
      left = true;
      if (heard == null) return;
      over = true;
      back(heard);
      ended();
    },
    onOver: (f) => { ended = f; },
  };
}

// Told to the thinking pass with his words, whatever it was in the middle of.
export const STEERED = `He said that just now, while you were working: he has seen what you're doing and is steering it. It comes before what you were doing and before anything he said earlier that it goes against. Change course where it says so; carry on with whatever it leaves standing. If he says stop or leave it, change nothing more. First say with tell what you're doing differently. The reply at the end is still the whole reply, for everything he has said.`;

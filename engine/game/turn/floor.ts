// The open floor. Once the opening lines are written, nobody is writing the scene any more:
// each voice is an agent of its own (agents/voiceAgent.ts), hears what was just said, and
// answers for itself whether it comes in and with how much (prompt/floor.ts). The one that needs
// it most speaks, everybody hears that, and they're asked again. One that goes off to do
// something isn't waited for: the others talk on, it's told what they say, and it comes back in
// with what it found. It's over when nobody has anything to add and nobody is still working.
import { repeats } from '../../prompt/repeat.ts';
import { WANTS, type Bid } from '../../prompt/floor.ts';

export interface Said { who: string; text: string }

export interface FloorInput {
  names: string[];
  talk: () => Said[]; // the turn so far, as it was shown
  // Asked, with everything said since it last heard. off() is called if it goes to do something.
  ask: (name: string, talk: Said[], off: () => void) => Promise<Bid | null>;
  hear?: (name: string, line: Said) => void; // told while it's off doing something
  say: (name: string, line: string) => void;
  done?: (name: string, work: string) => void; // what it made, for his page
  onError?: (name: string, e: unknown) => void;
  now?: () => number;
}

export interface FloorResult {
  asked: number; // how many times a voice was asked
  lines: Said[];
  worked: string[]; // who went off and did something
  ended: 'nobody had more to say' | 'long enough';
}

// Not how long a talk should be, only where one that won't stop is stopped.
export const MOST = 10;
export const LONGEST = 75_000;
// The longer they've gone on, the better the reason to go on has to be.
export const needed = (lines: number): number => Math.min(9, WANTS + Math.floor(lines / 2));

export async function openFloor({ names, talk, ask, hear, say, done, onError, now = Date.now }: FloorInput): Promise<FloorResult> {
  const from = now();
  const out: FloorResult = { asked: 0, lines: [], worked: [], ended: 'nobody had more to say' };
  const thinking = new Set<string>(); // asked, no answer yet
  const off = new Set<string>(); // and off doing something
  const heard = new Map<string, number>(); // how much of the talk each had when last asked
  const bids = new Map<string, Bid & { back: boolean }>();
  let moved = false;
  let wake: (() => void) | null = null;
  const move = () => { moved = true; wake?.(); };
  const change = async () => { if (!moved) await new Promise<void>((ok) => (wake = ok)); wake = null; moved = false; };

  const start = (who: string, sofar: Said[]) => {
    thinking.add(who);
    heard.set(who, sofar.length);
    out.asked++;
    void ask(who, sofar, () => {
      if (off.has(who)) return;
      off.add(who);
      if (!out.worked.includes(who)) out.worked.push(who);
      move();
    }).then((bid) => { if (bid) bids.set(who, { ...bid, back: off.has(who) || !!bid.work }); }, (e: unknown) => onError?.(who, e)).then(() => {
      thinking.delete(who);
      off.delete(who);
      move();
    });
  };

  for (;;) {
    const sofar = talk();
    const over = out.lines.length >= MOST || now() - from >= LONGEST;
    // Everyone but whoever just spoke (unless all the others are off doing something), and
    // nobody who has already passed on exactly this.
    const last = names.some((n) => n !== sofar.at(-1)?.who && !off.has(n)) || !off.size ? sofar.at(-1)?.who : null;
    if (!over) for (const who of names) if (!thinking.has(who) && !bids.get(who)?.back && who !== last && heard.get(who) !== sofar.length) start(who, sofar);
    if ([...thinking].some((w) => !off.has(w))) { await change(); continue; }

    const times = (who: string) => sofar.filter((s) => s.who === who).length;
    // Whoever is back from doing something goes first: that's what the rest were waiting on.
    const ready = [...bids].filter(([, b]) => b.back || (!over && (b.want >= needed(out.lines.length) || !sofar.length)))
      .sort(([a, x], [b, y]) => Number(y.back) - Number(x.back) || y.want - x.want || times(a) - times(b));
    let spoke = false;
    for (const [who, bid] of ready) {
      bids.delete(who);
      if (bid.work) done?.(who, bid.work);
      // Not if it only says again what's been said, or it's one that's never said to him.
      if (!bid.line || repeats(bid.line, sofar.map((s) => s.text)).length) continue;
      say(who, bid.line);
      const said = talk();
      if (said.length === sofar.length) continue;
      const line = said.at(-1)!;
      out.lines.push(line);
      for (const w of off) { hear?.(w, line); heard.set(w, said.length); }
      spoke = true;
      break;
    }
    // The rest wanted to answer something that isn't the last thing said any more.
    for (const [who, b] of bids) if (!b.back) bids.delete(who);
    if (spoke) continue;
    if (thinking.size) { await change(); continue; }
    if (bids.size) continue;
    return over ? { ...out, ended: 'long enough' } : out;
  }
}

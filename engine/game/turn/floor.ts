// The open floor. Once the opening lines are written, nobody is writing the scene any more:
// each voice is an agent of its own (agents/voiceAgent.ts), hears what was just said, and
// answers for itself whether it comes in and with how much (prompt/floor.ts). The one that needs
// it most speaks, everybody hears that, and they're asked again. One that goes off to do
// something isn't waited for: the others talk on, it's told what they say, and it comes back in
// with what it found. It's over when nobody has anything to add and nobody is still working.
import { repeats } from '../../prompt/repeat.ts';
import { WANTS, type Bid } from '../../prompt/floor.ts';

// aside: said while working (tools/tell.ts); the others hear it, but nobody is asked again just
// for that. him: he said it himself, while they were talking.
// over: whose line he cut in on. unsaid: written, but he cut in before it was heard.
export interface Said { who: string; text: string; aside?: boolean; him?: boolean; over?: string; unsaid?: boolean }

export interface FloorInput {
  names: string[];
  talk: () => Said[]; // the turn so far, as it was shown
  // Asked, with everything said since it last heard. off() is called if it goes to do something.
  // must: he said something and nobody has answered it, so this one does.
  ask: (name: string, talk: Said[], off: () => void, must: boolean) => Promise<Bid | null>;
  hear?: (name: string, line: Said) => void; // told while it's off doing something
  say: (name: string, line: string) => void;
  done?: (name: string, work: string) => void; // what it made, for his page
  onError?: (name: string, e: unknown) => void;
  onMove?: (moved: () => void) => void; // what to call when something was said from outside
  hurry?: () => boolean; // he's waiting to say something: nobody new comes in
  over?: () => boolean; // he has gone on to something else: it ends where it is
  now?: () => number;
}

export interface FloorResult {
  asked: number; // how many times a voice was asked
  lines: Said[];
  worked: string[]; // who went off and did something
  ended: 'nobody had more to say' | 'long enough' | 'he wants a word';
}

// Not how long a talk should be, only where one that won't stop is stopped.
export const MOST = 10;
export const LONGEST = 75_000;
// The longer they've gone on, the better the reason to go on has to be.
export const needed = (lines: number): number => Math.min(9, WANTS + Math.floor(lines / 2));

export async function openFloor({ names, talk, ask, hear, say, done, onError, onMove, hurry = () => false, over: gone = () => false, now = Date.now }: FloorInput): Promise<FloorResult> {
  let from = now();
  let before = 0; // lines said before he last spoke: what he says starts the talk again
  const out: FloorResult = { asked: 0, lines: [], worked: [], ended: 'nobody had more to say' };
  const thinking = new Set<string>(); // asked, no answer yet
  const off = new Set<string>(); // and off doing something
  const heard = new Map<string, number>(); // how much of the talk each had when last asked
  const bids = new Map<string, Bid & { back: boolean }>();
  let moved = false;
  let wake: (() => void) | null = null;
  const move = () => { moved = true; wake?.(); };
  onMove?.(move);
  const change = async () => { if (!moved) await new Promise<void>((ok) => (wake = ok)); wake = null; moved = false; };

  const loud = (l: Said[]) => l.filter((s) => !s.aside);
  let his = talk().filter((s) => s.him).length;

  let answered = loud(talk()).at(-1)?.him ? his - 1 : his; // how many of the things he said while they talked have been answered

  const start = (who: string, sofar: Said[], must = false) => {
    thinking.add(who);
    bids.delete(who); // what it wanted before was about something else
    heard.set(who, loud(sofar).length);
    out.asked++;
    void ask(who, sofar, () => {
      if (off.has(who)) return;
      off.add(who);
      if (!out.worked.includes(who)) out.worked.push(who);
      move();
    }, must).then((bid) => { if (bid) bids.set(who, { ...bid, back: off.has(who) || !!bid.work }); }, (e: unknown) => onError?.(who, e)).then(() => {
      thinking.delete(who);
      off.delete(who);
      move();
    });
  };

  for (;;) {
    if (gone()) return { ...out, ended: 'he wants a word' };
    const sofar = talk();
    const him = sofar.filter((s) => s.him).length;
    if (him > his) { his = him; from = now(); before = out.lines.length; }
    const said = loud(sofar);
    const lines = out.lines.length - before;
    const over = lines >= MOST || now() - from >= LONGEST || hurry();
    // Everyone but whoever just spoke (unless all the others are off doing something), and
    // nobody who has already passed on exactly this.
    const last = names.some((n) => n !== said.at(-1)?.who && !off.has(n)) || !off.size ? said.at(-1)?.who : null;
    if (!over) for (const who of names) if (!thinking.has(who) && !bids.get(who)?.back && who !== last && heard.get(who) !== said.length) start(who, sofar);
    if ([...thinking].some((w) => !off.has(w))) { await change(); continue; }

    const times = (who: string) => said.filter((s) => s.who === who && !s.unsaid).length;
    // Whoever is back from doing something goes first: that's what the rest were waiting on.
    const ready = [...bids].filter(([, b]) => b.back || (!over && (b.want >= needed(lines) || !said.length || (said.at(-1)!.him && b.want > 0))))
      .sort(([a, x], [b, y]) => Number(y.back) - Number(x.back) || y.want - x.want || times(a) - times(b));
    let spoke = false;
    for (const [who, bid] of ready) {
      bids.delete(who);
      if (bid.work) done?.(who, bid.work);
      // Not if it only says again what's been said, or it's one that's never said to him.
      if (!bid.line || repeats(bid.line, sofar.filter((s) => !s.unsaid).map((s) => s.text)).length) continue;
      say(who, bid.line);
      const then = talk();
      if (then.length === sofar.length) continue;
      const line = then.at(-1)!;
      out.lines.push(line);
      answered = him;
      for (const w of off) { hear?.(w, line); heard.set(w, loud(then).length); }
      spoke = true;
      break;
    }
    // The rest wanted to answer something that isn't the last thing said any more.
    for (const [who, b] of bids) if (!b.back) bids.delete(who);
    if (spoke) continue;
    if (thinking.size) { await change(); continue; }
    // He said something and they all stayed out of it: one of them answers, whoever has said least.
    if (him > answered && said.at(-1)?.him && !hurry()) {
      answered = him;
      start([...names].sort((a, b) => times(a) - times(b))[0]!, sofar, true);
      continue;
    }
    if (bids.size) continue;
    return over ? { ...out, ended: hurry() ? 'he wants a word' : 'long enough' } : out;
  }
}

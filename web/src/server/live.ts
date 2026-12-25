// The turn being written right now, kept so a page that reloads in the middle of it (a code
// edit, a crash, a refresh) can pick it up again: every event so far, then the rest as they
// come, audio included. Held on globalThis, so it outlives hot reloads of this module and
// of the engine.
import { randomUUID } from 'node:crypto';
import { createSteering, type Steering } from '../../../engine/index.ts';
import { game } from './game';
import { tell } from './screens';
import { mediaOf } from './media';

type Live = { id: string; at: number; /* when it last did something */ body: unknown; from: number; events: unknown[]; listeners: Set<(e: unknown) => void>; done: boolean; steering?: Steering };

// The one that has just finished is kept too, for a page whose connection dropped before its end.
const g = globalThis as unknown as { liveTurn?: Live | null; endedTurn?: Live | null };

// Two screens can both be asked to play: the second is told, and what it said goes back in its
// box. One that has done nothing for far too long no longer holds the game: a long one that's
// still at work does.
const STUCK = 6 * 60_000;
export const playing = () => !!g.liveTurn && !g.liveTurn.done && Date.now() - g.liveTurn.at < STUCK;

// Run a turn, sending each event to emit and keeping it for anyone who reattaches.
export async function runLive(body: unknown, emit: (e: unknown) => void, id: string = randomUUID()) {
  const live: Live = { id, at: Date.now(), body, from: 0, events: [], listeners: new Set([emit]), done: false, steering: createSteering({ stays: true }) };
  g.liveTurn = live; // taken at once, so a second one can't slip in while the thread is read
  const calls = new Map<string, { name: string; args: Record<string, unknown>; at: number }>();
  // A picture, video or sound a tool came across goes with its answer, to be shown.
  const withMedia = (e: unknown) => {
    const t = e as { type?: string; stage?: string; id: string; name: string; args?: Record<string, unknown>; result?: string };
    if (t?.type !== 'tool') return e;
    if (t.stage === 'call') calls.set(t.id, { name: t.name, args: t.args ?? {}, at: Date.now() });
    const c = t.stage === 'result' && calls.get(t.id);
    if (!c) return e;
    try {
      const media = mediaOf(c.name, c.args, t.result ?? '', c.at);
      return media.length ? { ...t, media } : e;
    } catch { return e; }
  };
  const say = (raw: unknown) => {
    const e = withMedia(raw);
    live.at = Date.now();
    live.events.push(e);
    for (const l of live.listeners) {
      try {
        l(e);
      } catch {} // a page that went away
    }
  };
  try {
    const thread = (await game.session({ open: false })) as { turns?: unknown[] };
    live.from = thread.turns?.length ?? 0;
    tell({ type: 'turn' });
    await game.turn(body, say, live.steering);
  } catch (e) {
    say({ type: 'error', error: (e as Error).message }); // said, or the page would take it for a dropped connection
  } finally {
    live.done = true;
    g.endedTurn = live;
    if (g.liveTurn === live) g.liveTurn = null;
    for (const l of live.listeners) l(null);
    tell({ type: 'moved' });
  }
}

// He says something while it's going, from any screen. true: whoever is working has it. false:
// it's his next turn (engine/game/turn/steering.ts).
// heard: how many of its lines he'd heard, if he cut in on them talking.
export const steer = (text: string, heard?: number): boolean => !!g.liveTurn && !g.liveTurn.done && !!g.liveTurn.steering?.say(text, heard);

// The page has said the last line: the voices needn't stay for him any longer.
export const allHeard = (id: string) => { if (g.liveTurn?.id === id) g.liveTurn.steering?.leave(); };

// He's starting a turn. One he cut in on ends where he'd heard to, and one that's only staying
// in case he cuts in lets him have the floor; either way the new one starts once it's put away.
const AWAY = 60_000;
export async function makeWay(cut?: { id: string; heard: number }): Promise<void> {
  if (cut) [g.liveTurn, g.endedTurn].find((t) => t?.id === cut.id)?.steering?.leave(cut.heard);
  const live = g.liveTurn;
  if (live?.steering?.staying) live.steering.leave();
  if (!live || live.done || !live.steering?.left) return;
  for (const from = Date.now(); !live.done && Date.now() - from < AWAY;) await new Promise((ok) => setTimeout(ok, 100));
}

// The turn in progress, if any: what was asked and where its lines start in the thread.
export const liveTurn = () => (g.liveTurn && !g.liveTurn.done ? { id: g.liveTurn.id, body: g.liveTurn.body, from: g.liveTurn.from } : null);

// Attach to the turn in progress: its events so far, then each new one; null at the end. With
// an id, to that one, from its `after`th event, even if it has just finished. Its id, or null
// if there's no such turn.
export function attach(emit: (e: unknown) => void, { id = '', after = 0 } = {}): string | null {
  const live = id ? [g.liveTurn, g.endedTurn].find((t) => t?.id === id) : g.liveTurn;
  if (!live || (live.done && !id)) return null;
  for (const e of live.events.slice(after)) emit(e);
  if (live.done) emit(null);
  else live.listeners.add(emit);
  return live.id;
}

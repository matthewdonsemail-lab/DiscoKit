// The turn being written right now, kept so a page that reloads in the middle of it (a code
// edit, a crash, a refresh) can pick it up again: every event so far, then the rest as they
// come, audio included. Held on globalThis, so it outlives hot reloads of this module and
// of the engine.
import { randomUUID } from 'node:crypto';
import { game } from './game';
import { tell } from './screens';

type Live = { id: string; at: number; body: unknown; from: number; events: unknown[]; listeners: Set<(e: unknown) => void>; done: boolean };

const g = globalThis as unknown as { liveTurn?: Live | null };

// Two screens can both be asked to play: the second is told, and what it said goes back in its
// box. One that has run far too long no longer holds the game.
const STUCK = 6 * 60_000;
export const playing = () => !!g.liveTurn && !g.liveTurn.done && Date.now() - g.liveTurn.at < STUCK;

// Run a turn, sending each event to emit and keeping it for anyone who reattaches.
export async function runLive(body: unknown, emit: (e: unknown) => void) {
  const live: Live = { id: randomUUID(), at: Date.now(), body, from: 0, events: [], listeners: new Set([emit]), done: false };
  g.liveTurn = live; // taken at once, so a second one can't slip in while the thread is read
  try {
    const thread = (await game.session({ open: false })) as { turns?: unknown[] };
    live.from = thread.turns?.length ?? 0;
    tell({ type: 'turn' });
    await game.turn(body, (e) => {
      live.events.push(e);
      for (const l of live.listeners) {
        try {
          l(e);
        } catch {} // a page that went away
      }
    });
  } finally {
    live.done = true;
    for (const l of live.listeners) l(null);
    if (g.liveTurn === live) g.liveTurn = null;
    tell({ type: 'moved' });
  }
}

// The turn in progress, if any: what was asked and where its lines start in the thread.
export const liveTurn = () => (g.liveTurn && !g.liveTurn.done ? { id: g.liveTurn.id, body: g.liveTurn.body, from: g.liveTurn.from } : null);

// Attach to the turn in progress: its events so far, then each new one; null at the end.
export function attach(emit: (e: unknown) => void): boolean {
  const live = g.liveTurn;
  if (!live || live.done) return false;
  for (const e of live.events) emit(e);
  live.listeners.add(emit);
  return true;
}

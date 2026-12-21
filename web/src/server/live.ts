// The turn being written right now, kept so a page that reloads in the middle of it (a code
// edit, a crash, a refresh) can pick it up again: every event so far, then the rest as they
// come, audio included. Held on globalThis, so it outlives hot reloads of this module and
// of the engine.
import { game } from './game';

type Live = { body: unknown; from: number; events: unknown[]; listeners: Set<(e: unknown) => void>; done: boolean };

const g = globalThis as unknown as { liveTurn?: Live | null };

// Run a turn, sending each event to emit and keeping it for anyone who reattaches.
export async function runLive(body: unknown, emit: (e: unknown) => void) {
  const thread = (await game.session({ open: false })) as { turns?: unknown[] };
  const live: Live = { body, from: thread.turns?.length ?? 0, events: [], listeners: new Set([emit]), done: false };
  g.liveTurn = live;
  try {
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
  }
}

// The turn in progress, if any: what was asked and where its lines start in the thread.
export const liveTurn = () => (g.liveTurn && !g.liveTurn.done ? { body: g.liveTurn.body, from: g.liveTurn.from } : null);

// Attach to the turn in progress: its events so far, then each new one; null at the end.
export function attach(emit: (e: unknown) => void): boolean {
  const live = g.liveTurn;
  if (!live || live.done) return false;
  for (const e of live.events) emit(e);
  live.listeners.add(emit);
  return true;
}

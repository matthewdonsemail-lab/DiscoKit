// DiscoKit restarting itself, once it has changed its own code (engine/reload). The whole
// process goes, not only the modules that changed: it exits with the code Next's own dev
// server restarts on, and `next dev` starts it again. It waits until every screen it's open on
// has gone quiet, so no voice is cut off, and for paid work still going behind the last turn.
import { backgroundDone, goingDown, readReload } from '../../../engine/index.ts';
import { repo } from './game';
import { playing } from './live';
import { pagesOpen, tell } from './screens';

const RESTART = 77; // Next's RESTART_EXIT_CODE (next/dist/server/lib/utils)
const ALONE = 120_000; // nobody looking: long enough to only have switched tabs
const SEEN = 1500; // for the pages to hear it's going before it goes

type Waiting = { quiet: Set<string>; aloneSince: number; going: boolean; timer: ReturnType<typeof setInterval> };
const g = globalThis as unknown as { reloading?: Waiting | null };

// Is there a change waiting to be restarted on? Then the pages are told, and it's watched for.
export function lineUp() {
  const note = readReload(repo);
  if (note?.state !== 'ready' || process.env.NODE_ENV !== 'development') return;
  tell({ type: 'reload', reload: note });
  g.reloading ??= { quiet: new Set(), aloneSince: Date.now(), going: false, timer: setInterval(() => void look(), 500) };
}

export function quietOn(page: string) {
  if (!g.reloading) lineUp(); // asked for by a turn whose page had gone
  g.reloading?.quiet.add(page);
}

async function look() {
  const w = g.reloading;
  if (!w || w.going) return;
  const pages = pagesOpen();
  if (pages.length) w.aloneSince = Date.now();
  if (playing()) return w.quiet.clear();
  if (pages.length ? !pages.every((p) => w.quiet.has(p)) : Date.now() - w.aloneSince < ALONE) return;
  w.going = true;
  await backgroundDone(60_000);
  // He said something meanwhile: after that one, then.
  if (playing()) {
    w.going = false;
    return w.quiet.clear();
  }
  const note = goingDown(repo);
  if (!note) {
    clearInterval(w.timer);
    g.reloading = null;
    return;
  }
  tell({ type: 'reloading', reload: note });
  console.log(`[life] reloading: ${note.title}`);
  setTimeout(() => process.exit(RESTART), SEEN);
}

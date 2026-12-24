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

type Waiting = { quiet: Set<string>; aloneSince: number; going: boolean; triedAt?: number; broken?: number; timer: ReturnType<typeof setInterval> };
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

// A change can break the page until the restart (a package that was just added): then nothing
// open can ever say it's quiet. Looked at now and then, and only believed twice running.
const LOOK = 10_000;
async function cantLoad(w: Waiting): Promise<boolean> {
  if (Date.now() - (w.triedAt ?? 0) < LOOK) return (w.broken ?? 0) > 1;
  w.triedAt = Date.now();
  const down = await fetch(`http://localhost:${process.env.PORT ?? 3000}/api/turn?peek=1`, { signal: AbortSignal.timeout(LOOK) }).then((r) => r.status >= 500, () => false);
  w.broken = down ? (w.broken ?? 0) + 1 : 0;
  return w.broken > 1;
}

async function look() {
  const w = g.reloading;
  if (!w || w.going) return;
  const pages = pagesOpen();
  if (pages.length) w.aloneSince = Date.now();
  if (playing()) return w.quiet.clear();
  if ((pages.length ? !pages.every((p) => w.quiet.has(p)) : Date.now() - w.aloneSince < ALONE) && !(await cantLoad(w))) return;
  if (w.going || playing()) return; // while it was looking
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

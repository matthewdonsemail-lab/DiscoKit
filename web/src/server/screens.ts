// Every screen the game is open on (this computer, your phone), told the moment something
// happens: a turn begins, the thread moves on, or the page itself has been updated. Each holds
// one stream (/api/live). Held on globalThis, so it outlives hot reloads of this module.
import { randomUUID } from 'node:crypto';
import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { cameBack, readReload, type ReloadNote } from '../../../engine/index.ts';

export type ScreenEvent = { type: 'hello'; boot: string; version: number; reload: ReloadNote | null } | { type: 'turn' } | { type: 'moved' } | { type: 'version'; version: number } | { type: 'reload' | 'reloading'; reload: ReloadNote };
type Hub = { pages?: Map<(e: ScreenEvent) => void, string>; boot: string; screens: Set<(e: ScreenEvent) => void>; version: number; seen: number; watch: ReturnType<typeof setInterval> | null };

const g = globalThis as unknown as { screens?: Hub };
// When any of the page's own files last changed. Tests aren't part of the page.
const stamp = (): number => {
  const src = resolve(process.cwd(), 'src');
  let newest = 0;
  try {
    for (const f of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
      if (!/\.(tsx?|css)$/.test(f) || f.endsWith('.test.ts')) continue;
      try { newest = Math.max(newest, statSync(resolve(src, f)).mtimeMs); } catch {}
    }
  } catch {}
  return newest;
};
const repo = resolve(process.cwd(), '..');
function hub(): Hub {
  if (!g.screens) {
    cameBack(repo); // a new process: if it stopped to change itself, this is it back
    g.screens = { boot: randomUUID(), screens: new Set(), version: stamp(), seen: 0, watch: null };
  }
  return g.screens;
}
// The pages it's open on now, by the name each gives itself (lib/turn.ts).
export const pagesOpen = (): string[] => [...(hub().pages?.values() ?? [])];

// A reload to tell a page that's just come: one waiting to happen, or one that just has.
const RECENT = 10 * 60_000;
function reloadNow(): ReloadNote | null {
  const n = readReload(repo);
  return n && (n.state !== 'back' || Date.now() - Date.parse(n.backAt ?? '') < RECENT) ? n : null;
}

export function tell(event: ScreenEvent) {
  for (const s of hub().screens) try { s(event); } catch {} // a screen that went away
}

// An update is told once the files have stopped changing, not at every save.
function look() {
  const h = hub();
  const now = stamp();
  if (now !== h.version && now === h.seen) tell({ type: 'version', version: (h.version = now) });
  h.seen = now;
}

export function watchScreen(emit: (e: ScreenEvent) => void, page = ''): () => void {
  const h = hub();
  if (!h.watch) h.version = stamp(); // nobody was watching: whatever changed meanwhile counts
  h.screens.add(emit);
  (h.pages ??= new Map()).set(emit, page);
  h.watch ??= setInterval(look, 4000);
  emit({ type: 'hello', boot: h.boot, version: h.version, reload: reloadNow() });
  return () => {
    h.screens.delete(emit);
    h.pages?.delete(emit);
    if (!h.screens.size && h.watch) { clearInterval(h.watch); h.watch = null; }
  };
}

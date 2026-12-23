// The same game on every screen you have it open on. This page hears from the server the
// moment something happens (server/screens.ts): a turn begun on your phone plays here too, a
// thread changed there changes here, and when the game itself is updated or restarted the page
// loads itself again. The screen you play on speaks; the others follow along quietly.
//
// Only while the page is on screen: a browser allows few connections, and one tab in the
// background would hold one for nothing. Coming back to it catches it up.
import type { AppStore } from '~/store';
import { game } from '~/store/gameSlice';
import { runTurn, PAGE, followed, sounding } from './turn';
import { justReloaded, type Reload } from './reload';

type LiveTurn = { id: string; from: number; body: { say?: string; option?: never; opening?: boolean; reload?: string; page?: string } };
type Saved = { id: number; turns: { who: string; text: string }[] };
// How the page lays a saved thread out (Game.tsx has the way, for its first load).
export type Lay = (saved: Saved, live: LiveTurn | null) => void;

const DEAD = 40_000; // the server says something every 15 s: this long without, it's gone
const TYPING = 5000;

export function followGame(store: AppStore, lay: Lay): () => void {
  let source: EventSource | null = null;
  let heardAt = 0;
  let first: { boot: string; version: number } | null = null;
  let stale = false; // the page is an old one, waiting for a quiet moment to load again
  let again = false; // something happened while it was busy
  let catching = false;
  let thread: number | null = null;
  let typedAt = 0;
  let over = false;
  let waiting: Reload | null = null; // it has changed itself, and restarts when it's quiet here
  let back: Reload | null = null; // it has just come back, to be announced

  const free = () => { const s = store.getState().game; return !document.hidden && !s.busy && !s.loading; };

  async function catchUp() {
    if (catching || !free()) return void (again = true);
    catching = true;
    again = false;
    try {
      const get = (u: string) => fetch(u, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
      const live = (await get('/api/turn?peek=1')) as LiveTurn | null;
      // One this page is playing, or has played, is here already.
      const theirs = live && live.body.page !== PAGE && !followed.has(live.id) ? live : null;
      const saved = (await get('/api/session?open=0')) as Saved;
      if (!free()) return void (again = true);
      const turns = theirs ? saved.turns.slice(0, theirs.from) : saved.turns;
      const last = turns.findLast((t) => t.who !== 'Thought');
      const here = new Set(store.getState().game.lines.map((l) => ('text' in l ? l.text : '')));
      const moved = (thread != null && thread !== saved.id) || (last ? !here.has(last.text) : here.size > 0);
      thread = saved.id;
      if (moved && !(live && !theirs)) lay({ ...saved, turns }, theirs);
      if (theirs) void runTurn(store, theirs.body, { resume: true, quiet: true, id: theirs.id });
    } catch {
      again = true; // the server is restarting: tried again below
    } finally {
      catching = false;
    }
  }

  function refresh() {
    // Mid-restart, the new page the moment there's one to be had.
    if (stale && store.getState().game.reload?.stage === 'down') return location.reload();
    if (!stale || waiting || !free() || sounding() || Date.now() - typedAt < TYPING) return;
    location.reload(); // what's in the box is kept (ChatBox)
  }

  // Quiet here: the voices are done and you aren't in the middle of typing. The server restarts
  // once every screen says so (server/reload.ts).
  function settle() {
    if (!free() || sounding() || store.getState().game.reload) return;
    if (back && !stale) {
      const reload = back;
      back = null;
      if (justReloaded(reload)) store.dispatch(game.setReload({ stage: 'back', ...reload }));
    } else if (waiting && Date.now() - typedAt >= TYPING) {
      void fetch('/api/reload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quiet: PAGE }) }).catch(() => {});
    }
  }

  function open() {
    if (source || over || document.hidden) return;
    heardAt = Date.now();
    const es = (source = new EventSource(`/api/live?page=${PAGE}`));
    es.onmessage = (m) => {
      heardAt = Date.now();
      const e = JSON.parse(m.data) as { type: string; boot?: string; version?: number; reload?: Reload | null };
      if (e.type === 'hello') {
        first ??= { boot: e.boot!, version: e.version! };
        if (first.boot !== e.boot || first.version !== e.version) stale = true;
        waiting = e.reload?.state === 'ready' ? e.reload : null;
        if (e.reload?.state === 'back') back = e.reload;
        void catchUp();
      } else if (e.type === 'version') stale = true;
      else if (e.type === 'reload') waiting = e.reload ?? null;
      else if (e.type === 'reloading' && e.reload) {
        waiting = null;
        store.dispatch(game.setReload({ stage: 'down', ...e.reload }));
      } else if (e.type === 'turn' || e.type === 'moved') void catchUp();
    };
  }
  function close() {
    source?.close();
    source = null;
  }

  const seen = () => {
    if (document.hidden) return close();
    open();
    void catchUp();
  };
  const typed = () => { typedAt = Date.now(); };
  document.addEventListener('visibilitychange', seen);
  addEventListener('pageshow', seen);
  addEventListener('input', typed);
  open();
  const tick = setInterval(() => {
    // Gone quiet, or refused for good: opened afresh.
    if (source && (source.readyState === EventSource.CLOSED || Date.now() - heardAt > DEAD)) close();
    open();
    if (again) void catchUp();
    refresh();
    settle();
  }, 1000);
  return () => {
    over = true;
    clearInterval(tick);
    close();
    document.removeEventListener('visibilitychange', seen);
    removeEventListener('pageshow', seen);
    removeEventListener('input', typed);
    store.dispatch(game.setAutoAt(null));
  };
}

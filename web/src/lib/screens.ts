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

type LiveTurn = { id: string; from: number; body: { say?: string; option?: never; opening?: boolean; page?: string } };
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
    if (!stale || !free() || sounding() || Date.now() - typedAt < TYPING) return;
    location.reload(); // what's in the box is kept (ChatBox)
  }

  function open() {
    if (source || over || document.hidden) return;
    heardAt = Date.now();
    const es = (source = new EventSource('/api/live'));
    es.onmessage = (m) => {
      heardAt = Date.now();
      const e = JSON.parse(m.data) as { type: string; boot?: string; version?: number };
      if (e.type === 'hello') {
        first ??= { boot: e.boot!, version: e.version! };
        if (first.boot !== e.boot || first.version !== e.version) stale = true;
        void catchUp();
      } else if (e.type === 'version') stale = true;
      else if (e.type === 'turn' || e.type === 'moved') void catchUp();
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

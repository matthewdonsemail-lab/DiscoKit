// When the painting draws: at most 30 times a second, and only while someone can see it. When
// nobody can, the loop stops altogether, and wake() starts it again; call it on every change
// that allowed() depends on. The rules are in plans/web/lib/prism/mount_prism.md.

// Two frames are at least this far apart. A little under 1/30 s, so a refresh that comes a
// hair early on a 60 Hz screen still counts as the second one.
export const GAP = 1000 / 30 - 2;

type Refresh = { request: (f: (now: number) => void) => number; cancel: (id: number) => void };
const browser: Refresh = { request: (f) => requestAnimationFrame(f), cancel: (id) => cancelAnimationFrame(id) };

// draw gets the seconds since the last frame, never more than 0.1: no jump after a rest.
export function createDrawLoop(allowed: () => boolean, draw: (dt: number) => void, refresh: Refresh = browser) {
  let id: number | null = null;
  let last = -Infinity;
  let stopped = false;
  const tick = (now: number) => {
    id = null;
    if (stopped || !allowed()) return;
    id = refresh.request(tick);
    if (now - last < GAP) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    draw(dt);
  };
  const wake = () => {
    if (id === null && !stopped && allowed()) id = refresh.request(tick);
  };
  wake();
  return {
    wake,
    stop() {
      stopped = true;
      if (id !== null) refresh.cancel(id);
      id = null;
    },
  };
}

// The same, on this page: only in a tab that's showing, in the window you're in. Clicking into
// another window leaves the picture still, on its last frame.
export function drawWhileSeen(draw: (dt: number) => void, uncovered: () => boolean = () => true) {
  let focused = true; // until told otherwise, so a page that loads behind another isn't left blank
  const allowed = () => uncovered() && !document.hidden && focused;
  const loop = createDrawLoop(allowed, draw);
  const onFocus = () => { focused = true; loop.wake(); };
  const onBlur = () => { focused = false; };
  addEventListener('focus', onFocus);
  addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', loop.wake);
  return {
    allowed,
    wake: loop.wake,
    stop() {
      loop.stop();
      removeEventListener('focus', onFocus);
      removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', loop.wake);
    },
  };
}

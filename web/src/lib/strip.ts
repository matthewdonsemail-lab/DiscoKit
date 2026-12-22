// While a check resolves, the film strip down the column's edges runs upward, ticking at
// each frame mark like the video's clicks (0.1 s apart, getting louder), then slows and
// rests on the result. The column registers itself (setStripElement).
import { play } from './audio';
import { onPhone } from './touch';

const STRIP_SPEED = 5200; // px/s, fast like the game's; with a 520 px step, 10 clicks a second
const STRIP_STEP = 520;

let el: HTMLElement | null = null;
let strip: { off: number; v: number; target: number; last: number; started: number; next: number } | null = null;

export const setStripElement = (e: HTMLElement | null) => void (el = e);

export function stripSpin() {
  if (strip || !el) return;
  const s = { off: 0, v: 0, target: STRIP_SPEED, last: performance.now(), started: performance.now(), next: STRIP_STEP };
  strip = s;
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - s.last) / 1000);
    s.last = now;
    s.v += (s.target - s.v) * Math.min(1, dt * (s.target ? 6 : 9)); // ease up to speed, ease down to rest
    s.off -= s.v * dt;
    if (-s.off >= s.next) {
      s.next += STRIP_STEP;
      if (s.target) play('tick', { volume: Math.min(1, 0.35 + (now - s.started) / 1600) });
    }
    if (el && !onPhone()) el.style.backgroundPosition = `0 0, center ${s.off.toFixed(1)}px`;
    if (s.target || s.v > 4) requestAnimationFrame(frame);
    else strip = null; // at rest where it stopped
  };
  requestAnimationFrame(frame);
}

export function stripRest() {
  if (strip) strip.target = 0;
}

// Where the column is while lines are heard. The line being spoken sits in the middle of the
// window, live or replayed. Scroll up to read and it stays where you are, whatever comes in;
// reach the foot again, move the turn on or answer, and it keeps up again.
import { onPhone } from './touch';

const NEAR = 90; // this close to the foot is at the foot
const EDGE = 40; // room kept above a line too tall to centre
const UNDER = 24; // and under what's below it
const ROOM = 0.5; // of the window, kept free under the thread so its last line can be centred too

let following = true;
let last = 0;
let frame: ReturnType<typeof setTimeout> | 0 = 0; // the glide under way, or 0
let paint = 0; // the same, where it moves with the screen
let roomy: HTMLElement | null = null; // the column, while it has that room

export const isFollowing = () => following;

// Keep up with what's next.
export const follow = () => void (following = true);

// How far down the thread's real foot is, not counting that room.
const footOf = (c: HTMLElement) => c.scrollHeight - c.clientHeight - (roomy === c ? innerHeight * ROOM : 0);

export function toFoot(c: HTMLElement) {
  halt();
  c.scrollTo({ top: footOf(c), behavior: 'smooth' });
}

const halt = () => {
  clearTimeout(frame);
  cancelAnimationFrame(paint);
  frame = 0;
};

// Every scroll. The page's own glide says nothing about you; any other move up, away from the
// foot, is you going back to read.
export function scrolled(c: HTMLElement) {
  if (!frame) {
    if (footOf(c) - c.scrollTop < NEAR) following = true;
    else if (c.scrollTop < last - 1) following = false;
  }
  last = c.scrollTop;
}

// Bring a spoken line to the middle of the window. back: you went back to it, so new lines
// don't pull you away. It measures as it goes, so it lands even if the page shifts under it;
// your wheel or finger takes over at once.
export function showLine(key: number, back = true) {
  halt();
  const line = document.querySelector<HTMLElement>(`.column [data-key="${key}"]`);
  const c = line?.closest<HTMLElement>('.column');
  if (!line || !c) return;
  if (back) following = false;
  if (roomy !== c) {
    c.style.paddingBottom = `calc(8vh + ${ROOM * 100}vh)`;
    roomy = c;
  }
  const phone = onPhone();
  const left = () => {
    const r = line.getBoundingClientRect();
    let by = r.top - Math.max(EDGE, (innerHeight - r.height) / 2);
    // As it plays, what's under it stays in sight too, the steps being done and CONTINUE, as far
    // as there's room for them with the line.
    const under = back ? null : (c.querySelector(':scope > .options.continue') ?? c.querySelector(':scope > .steps:not(.line)'));
    if (under) {
      const foot = document.querySelector('.hud')?.getBoundingClientRect().top ?? innerHeight;
      by = Math.max(by, Math.min(under.getBoundingClientRect().bottom + UNDER - foot, r.top - EDGE * (phone ? 2 : 1)));
    }
    const to = c.scrollTop + by;
    return Math.max(0, Math.min(to, c.scrollHeight - c.clientHeight)) - c.scrollTop;
  };
  c.addEventListener('wheel', halt, { once: true, passive: true });
  c.addEventListener('touchstart', halt, { once: true, passive: true });
  // On a timer, by the clock: animation frames can be slow or stop altogether behind the
  // painting. However few steps it gets, it's there within a second. A phone has no painting
  // running, so there it moves with the screen, smoothly.
  const start = performance.now();
  let before = start;
  const step = () => {
    clearTimeout(frame);
    const now = performance.now();
    const by = left();
    if (Math.abs(by) < 1.5 || now - start > 900) {
      c.scrollTop += by;
      return void (frame = 0);
    }
    c.scrollTop += Math.sign(by) * Math.max(1, Math.abs(by) * (1 - Math.exp(-(now - before) / 150)));
    before = now;
    next();
  };
  const next = () => {
    if (!phone) return void (frame = setTimeout(step, 16));
    paint = requestAnimationFrame(step);
    frame = setTimeout(() => { cancelAnimationFrame(paint); step(); }, 120); // the screen went off
  };
  next();
}

// Lines come in one at a time, each held long enough to read before the next.
// Click the text or press Space to move on sooner; click a spoken line to hear it again.
import { story } from './column.ts';
import { msg } from './chatBar.ts';
import { speakLine } from '../../audio/index.ts';

interface Step { fn: () => unknown; ms: number; instant: boolean }
const reveal: Step[] = [];
let revealing: Promise<void> | null = null;
let skip: (() => void) | null = null;
// Click or Space cuts a spoken line short (or stops waiting for its voice).
let skipSpeech: (() => void) | null = null;
export const setSkipSpeech = (fn: (() => void) | null) => { skipSpeech = fn; };

// Queue a step; it runs after the ones before it, then holds for ms.
// instant: the step before it doesn't wait out its hold (options appear the moment
// the last line is fully shown).
export function enqueue(fn: () => unknown, ms = 0, instant = false): Promise<void> {
  reveal.push({ fn, ms, instant });
  revealing ??= pump();
  return revealing;
}
async function pump() {
  while (reveal.length) {
    const { fn, ms } = reveal.shift()!;
    await fn(); // a step may wait (a voice speaking its line)
    const start = performance.now();
    await new Promise<void>((ok) => {
      skip = ok;
      const tick = () => {
        // Options don't wait on the last line: they appear the moment it's shown fully.
        if (performance.now() - start >= ms || reveal[0]?.instant) return ok();
        setTimeout(tick, 80);
      };
      tick();
    });
    skip = null;
  }
  revealing = null;
}

story.addEventListener('click', (e) => {
  const target = e.target as Element;
  if (target.closest('a, form')) return;
  const spoken = target.closest<HTMLElement>('p[data-audio]');
  if (spoken && !skipSpeech) return void speakLine(spoken.dataset.audio ?? ''); // hear a line again
  skip?.();
  skipSpeech?.();
});
document.addEventListener('keydown', (e) => {
  if (e.key === ' ' && document.activeElement !== msg && (skip || skipSpeech)) { e.preventDefault(); skip?.(); skipSpeech?.(); }
});

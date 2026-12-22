// How a press feels on a phone: a small buzz with every tap that does something. Android has
// navigator.vibrate. An iPhone's browsers don't, but they buzz when a switch is flipped, so a
// hidden one is flipped for them. From iOS 26.5 only a finger on the switch itself is said to
// do it, so CONTINUE has one laid over it, unseen (.native-tap, Continue.tsx).
export const PHONE = '(max-width: 699px)';
export const onPhone = () => matchMedia(PHONE).matches;
const TAPS = 'button, a, summary, p[data-audio], .cabinet-screen li, .settings label';

let flip: HTMLLabelElement | null = null;
function buzz() {
  if (navigator.vibrate) return void navigator.vibrate(10);
  if (!('switch' in HTMLInputElement.prototype)) return;
  if (!flip) {
    flip = document.createElement('label');
    flip.style.display = 'none';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('switch', '');
    flip.append(box);
    document.head.append(flip);
  }
  flip.click();
}

// Listens for every tap in the game. Gives back how to stop.
export function feelTaps(): () => void {
  if (!matchMedia('(hover: none)').matches) return () => {};
  const tap = (e: MouseEvent) => {
    const at = e.target as Element;
    if (!e.isTrusted || !at.closest) return; // its own flip of the switch comes through here too
    const native = at.closest('.native-tap');
    if (native && !navigator.vibrate) return; // the finger flipped a real one
    const on = native ?? at.closest(TAPS);
    if (on && !on.matches(':disabled')) buzz();
  };
  // iOS only shows a press (:active) on a page that listens for touches.
  const touch = () => {};
  addEventListener('click', tap, true);
  addEventListener('touchstart', touch, { passive: true });
  return () => {
    removeEventListener('click', tap, true);
    removeEventListener('touchstart', touch);
  };
}

// Skill checks on the page: the odds card beside a check option, the film strip
// spinning while it resolves, and the roll with its result.
import { story } from './column.ts';
import { play } from '../../audio/index.ts';
import { burst } from '../../fx/checkfx.ts';
import { attrColor } from '../../constants/attributes.ts';
import { PIPS, STRIP_SPEED, STRIP_STEP } from '../../constants/checks.ts';
import { chance, oddsWord } from '../../utils/dice.ts';
import { esc } from '../../utils/html.ts';
import type { Check, CheckOption } from '../../types/life.ts';

const odds = document.createElement('div');
odds.id = 'lifeodds';
document.body.appendChild(odds);

export const die = (n: number) => `<div class="die">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[n]?.includes(i) ? 'on' : ''}"></i>`).join('')}</div>`;

// The check card, like the game's: the skill on a painted bar in its attribute's
// colour, the odds, the rule, and the two rolls that always lose and always win.
export function showOdds(o: CheckOption, el: HTMLElement) {
  const level = o.level ?? 3; // your level in the skill, from your messages
  const p = chance(o.target, level);
  odds.className = o.red ? 'red' : 'white';
  odds.innerHTML = `<div class="head" style="--c:${attrColor(o.cls) ?? '#cbc5b7'}"><span>${esc(o.skill)}: ${level}</span></div>
    <div class="word" style="color:${attrColor(o.cls) ?? '#E4b934'}">${oddsWord(p)}</div><div class="pct">${p}%</div>
    <div class="rule">This is a ${o.red ? 'Red' : 'White'} Check.<br>${o.red ? 'You only get one try.' : 'You may retry it.'}</div>
    <div class="always"><div><div class="pair">${die(1)}${die(1)}</div>Always loses</div><div><div class="pair">${die(6)}${die(6)}</div>Always wins</div></div>
    <div class="math">${esc(o.difficulty)} ${o.target}</div>`;
  // Beside the column on its left, like the game; over the column's edge when there's no room.
  const col = story.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  odds.style.left = `${Math.max(8, col.left - 236)}px`;
  odds.style.top = `${Math.max(12, Math.min(innerHeight - 330, r.top - 120))}px`;
  requestAnimationFrame(() => odds.classList.add('on'));
}
export const hideOdds = () => odds.classList.remove('on');

// While a check resolves, the film strip down the column's edges runs upward,
// ticking at each frame mark like the video's clicks (0.1 s apart, getting louder),
// then slows and rests on the result.
interface Strip { off: number; v: number; target: number; last: number; started: number; next: number; raf?: number }
let strip: Strip | null = null;
export function stripSpin() {
  if (strip) return;
  const s: Strip = { off: 0, v: 0, target: STRIP_SPEED, last: performance.now(), started: performance.now(), next: STRIP_STEP };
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
    story.style.backgroundPosition = `0 0, center ${s.off.toFixed(1)}px`;
    if (s.target || s.v > 4) s.raf = requestAnimationFrame(frame);
    else strip = null; // at rest where it stopped
  };
  s.raf = requestAnimationFrame(frame);
}
export function stripRest() { if (strip) strip.target = 0; }

// The roll: two dice and the result banner, over the shader haze (or a CSS ripple without WebGL).
export function showRoll(c: Check) {
  document.getElementById('liferoll')?.remove();
  const el = document.createElement('div');
  el.id = 'liferoll';
  el.className = c.success ? 'win' : 'lose';
  el.innerHTML = `<div class="dice">${die(c.dice[0])}${die(c.dice[1])}</div>
    <div class="banner">Check ${c.success ? 'success' : 'failure'}</div>`;
  document.body.appendChild(el);
  stripRest();
  play('lamp');
  // The banner expands in, holds, then it all fades out.
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3300);
  // The shader haze over the whole screen, like the game's; the CSS ripple only without WebGL.
  if (burst(c.success)) return;
  el.insertAdjacentHTML('afterbegin', `<div class="glow" style="background:${c.success ? '#2f9a5e' : '#be3c1c'}"></div>`);
  document.getElementById('liferipple')?.remove();
  const rip = document.createElement('div');
  rip.id = 'liferipple';
  rip.className = c.success ? 'win' : 'lose';
  rip.innerHTML = '<div class="wash"></div><div class="ring"></div><div class="ring"></div><div class="ring"></div>';
  if (!c.success) rip.style.opacity = '.6';
  document.body.appendChild(rip);
  setTimeout(() => rip.remove(), 3500);
}

// Your life, played in the main game: a chat box under the story, the skills
// answering in the game's own styling, and Savant-written options to pick from,
// skill checks included. The conversation is saved on the server and picked up
// again on every load.
// Your life is the game: the template's demo story is hidden, and this takes its place.
//
// The page is built by these modules as they load, in this order:
//   column.ts   the #life column (and the speaker portrait)
//   checks.ts   the odds card, the film strip and the roll
//   chatBar.ts  the chat box and the sound / restart / character links
//   reveal.ts   the queue that shows lines one at a time
//   lines.ts    lines, voices, thoughts, options
//   turn.ts     playing a turn against /api/turn
//   skeleton.ts the loading skeleton
import '../../fx/prism.ts';
import '../../audio/index.ts';
import '../../fx/checkfx.ts';
import { show, state, story, toEnd } from './column.ts';
import { bar, go, grow, msg } from './chatBar.ts';
import { renderOptions, renderTurn } from './lines.ts';
import { pickOption, send } from './turn.ts';
import { showSkeleton } from './skeleton.ts';
import { LIFE_CSS } from './styles.ts';
import { play } from '../../audio/index.ts';
import { addStyle } from '../../utils/dom.ts';
import type { Session } from '../../types/life.ts';

addStyle(LIFE_CSS);

bar.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = msg.value.trim();
  if (!text || go.disabled) return;
  msg.value = '';
  grow();
  play('pick');
  send({ say: text });
});
// Number keys pick an option, like the game.
document.addEventListener('keydown', (e) => {
  if (document.activeElement === msg || go.disabled) return;
  const n = Number(e.key);
  const opts = story.querySelectorAll<HTMLAnchorElement>('p.choice.life a');
  if (n >= 1 && n <= opts.length) opts[n - 1]!.click();
});

// Pick up where you left off. A skeleton holds the card's shape while the session
// loads (a fresh game takes a few seconds to write its opening), then it all comes in at once.
// The skeleton is pinned over the column (fixed, out of the flow), so nothing
// underneath moves while it shows. The real lines are laid out hidden beneath it,
// with the fonts loaded and the column already scrolled to the end; then the
// skeleton wipes away and they write in exactly where they already sit.
story.classList.add('loading', 'prep');
const skeleton = showSkeleton();
const [session] = await Promise.all([
  fetch('/api/session').then((r) => r.json() as Promise<Session>).catch((): Session => ({ turns: [] })),
  // Lay out in the final fonts, so text doesn't reflow when they arrive.
  Promise.all(['400 16px Spectral', '600 16px Spectral', '400 16px Geologica'].map((f) => document.fonts.load(f))).catch(() => {}),
]);
const before = new Set(story.children);
state.quietLoad = true;
// Then the newest lines write in one after another; older ones, out of view, just appear.
const arrive = () => {
  const added = [...story.children].filter((el): el is HTMLElement => !before.has(el) && el !== bar);
  added.slice(-9).forEach((el, i) => { el.style.setProperty('--d', `${i * 110}ms`); el.classList.add('life-in'); });
  bar.classList.add('life-in');
  bar.style.setProperty('--d', `${Math.min(added.length, 9) * 110}ms`);
};
if (session.turns.length) {
  session.turns.forEach(renderTurn);
  // Everything up to the last voice has been read already.
  const said = story.querySelectorAll('p:not(.choice):not(.life-wait)');
  said.forEach((p, i) => { if (i < said.length - 1) p.classList.add('greyed'); });
  renderOptions(session.options ?? [], pickOption);
  // The painting switches once, to whoever spoke last.
  const last = [...session.turns].reverse().find((t) => t.id && !String(t.id).startsWith('thought:'));
  if (last) show(`skills/${last.id}.png`, last.cls);
} else {
  renderTurn({ who: 'Volition', id: 'volition', cls: 'psy', check: 'Trivial: Success', text: "Go on. Say what's happening. We're all listening." });
  show('skills/volition.png', 'psy');
}
state.quietLoad = false;
// Picking up a saved conversation: start at the latest lines, while still hidden.
toEnd(false);
// The skeleton wipes away, bar by bar, then the lines write in where they already are.
await skeleton.wipe();
story.classList.remove('loading', 'prep');
arrive();

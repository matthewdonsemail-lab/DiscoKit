// Writing the conversation into the column: lines, the skills' voices, thoughts,
// saved turns, and your options.
import { show, state, story, toEnd } from './column.ts';
import { bar, go } from './chatBar.ts';
import { hideOdds, showOdds } from './checks.ts';
import { play } from '../../audio/index.ts';
import { esc } from '../../utils/html.ts';
import { query } from '../../utils/dom.ts';
import type { Check, CheckOption, Option, Turn, VoiceLine } from '../../types/life.ts';

// A check option has its skill (and with it its difficulty and target).
export const isCheck = (o: Option | undefined): o is CheckOption => !!o?.skill;

// A paragraph in the column, just above the chat box.
export function line(html: string, cls = ''): HTMLParagraphElement {
  const p = document.createElement('p');
  if (cls) p.className = cls;
  p.innerHTML = html;
  story.insertBefore(p, bar);
  if (state.live) toEnd(true);
  return p;
}

// Like the game: what you've already read dims, and only the newest line is bright.
export function dimOld() {
  story.querySelectorAll('p:not(.greyed):not(.choice):not(.life-wait)').forEach((p) => p.classList.add('greyed'));
}

// Your pick of a check option, as the game writes it: "[Logic - Medium 10] …".
export const checkLabel = (o: { cls?: string | null; skill: string; difficulty: string; target: number }) =>
  `<span class="${o.cls}">[${esc(o.skill)} - ${esc(o.difficulty)} ${o.target}]</span>`;

// A skill's line as it arrives: it writes in, its portrait comes up, and its sounds play.
export function voiceLine(v: VoiceLine, rolled = false) {
  dimOld();
  const p = line(`<span class="${v.cls}">${esc(v.skill.toUpperCase())}</span> <span class="check">[${esc(v.check)}]</span> — ${esc(v.text)}`, 'hide');
  requestAnimationFrame(() => requestAnimationFrame(() => p.classList.remove('hide')));
  show(v.portrait, v.cls);
  play('voice');
  play('line', { delay: 0.12 });
  // Its passive check, heard like the game's: an accent if it passes, a tsk if not.
  // A check you rolled already had its result sound.
  if (!rolled && /: Success/.test(v.check)) play('passivePass', { delay: 0.05 });
  if (!rolled && /: Failure/.test(v.check)) play('passiveFail', { delay: 0.05 });
  return p;
}

// A thought gained or internalized, as the game shows it in the log.
export function thoughtLine(stage: string, name: string, text?: string, effects: string[] = []) {
  const fx = effects.length ? ` <span class="fx">${effects.map(esc).join(' · ')}</span>` : '';
  return line(`<span class="thoughtname">Thought ${esc(stage.toLowerCase())}: ${esc(name)}</span>${fx}<span class="thoughttext">${esc(text ?? '')}</span>`, 'thoughtrec');
}

// A saved (or just said) line of the thread.
export function renderTurn(t: Turn) {
  if (t.who === 'Thought') {
    const [name = '', ...rest] = String(t.text).split(' — ');
    thoughtLine(String(t.check ?? 'gained'), name, rest.join(' — '));
    return;
  }
  if (t.who === 'You') {
    if (t.check) {
      // Your turns carry the check you rolled.
      const c = t.check as Check;
      // The result reads in the skill's own line, "[Medium: Success]", as in the game.
      line(`${checkLabel(c)} ${esc(t.text)}`, 'you greyed');
    } else line(esc(t.text), 'you greyed'); // the template's CSS adds "YOU —"
    return;
  }
  const said = line(`<span class="${t.cls}">${esc(t.who.toUpperCase())}</span> <span class="check">[${esc(t.check)}]</span> — ${esc(t.text)}`);
  if (t.audio) said.dataset.audio = t.audio; // click it to hear it again
  if (t.id && !t.id.startsWith('thought:') && !state.quietLoad) show(`skills/${t.id}.png`, t.cls);
}

// Your next options, numbered by the template; a check option shows its odds on hover.
export function renderOptions(options: Option[], pick: (o: Option) => void) {
  story.querySelectorAll('p.choice.life').forEach((p) => p.remove());
  options.forEach((o) => {
    const p = document.createElement('p');
    p.className = `choice life${o.skill ? (o.red ? ' red' : ' white') : ''}`;
    const label = isCheck(o) ? `${checkLabel(o)} ` : '';
    p.innerHTML = `<a href="#">${label}${esc(o.text)}</a>`; // the template numbers choices itself
    p.addEventListener('mouseenter', () => { play('hover'); if (isCheck(o)) showOdds(o, p); });
    p.addEventListener('mouseleave', hideOdds);
    query('a', p).addEventListener('click', (e) => {
      e.preventDefault();
      hideOdds();
      play('pick');
      if (!go.disabled) pick(o);
    });
    story.insertBefore(p, bar);
  });
  query('.lifeopt', bar).dataset.n = String(options.length + 1);
  if (state.live) toEnd(true);
}

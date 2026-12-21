// The voices page: you say something; 1–3 skills answer through /api/voices, each in its own voice.
import { esc } from '../utils/html.ts';
import { byId } from '../utils/dom.ts';
import { sleep } from '../utils/async.ts';
import type { SkillEntry } from '../types/skills.ts';
import type { VoicesResponse } from '../types/api.ts';

const log = byId('log');
const msg = byId<HTMLTextAreaElement>('msg');
const go = byId<HTMLButtonElement>('go');
const portrait = byId<HTMLImageElement>('portrait');
const rankEl = byId('rank');
const force = byId<HTMLSelectElement>('force');
const sayForm = () => byId<HTMLFormElement>('say');
// What's been said so far, sent along so the skills answer in context.
const history: { who: string; text: string }[] = [];

const skills = (await (await fetch('skills/index.json')).json()) as SkillEntry[];
force.innerHTML += skills.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');

const add = (html: string, cls: string) => {
  const p = document.createElement('p');
  p.className = `turn ${cls}`;
  p.innerHTML = html;
  log.appendChild(p);
  log.scrollTop = log.scrollHeight;
  return p;
};

async function say(text: string) {
  add(`<b>You</b> — ${esc(text)}`, 'you');
  const waiting = add('The voices stir…', 'wait');
  go.disabled = true;
  try {
    const r = (await (
      await fetch('/api/voices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: history.slice(-12), skill: force.value || undefined }),
      })
    ).json()) as VoicesResponse;
    waiting.remove();
    if (r.error) return add(`Something went wrong: ${esc(r.error)}`, 'wait');
    history.push({ who: 'You', text });
    for (const v of r.voices) {
      portrait.src = v.portrait;
      add(`<b class="${v.attribute}" data-id="${v.id}">${esc(v.skill)}</b> <span class="check">[${esc(v.check)}]</span> — ${esc(v.text)}`, 'voice');
      history.push({ who: v.skill, text: v.text });
      await sleep(700);
    }
    rankEl.textContent = 'ranked: ' + r.ranking.map((x) => x.name).join(' · ');
  } catch (e) {
    waiting.remove();
    add(`Something went wrong: ${esc((e as Error).message)}`, 'wait');
  } finally {
    go.disabled = false;
    msg.focus();
  }
}

sayForm().addEventListener('submit', (e) => {
  e.preventDefault();
  const text = msg.value.trim();
  if (!text || go.disabled) return;
  msg.value = '';
  say(text);
});
msg.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sayForm().requestSubmit();
  }
});
// Click a skill's name to let only that skill answer next.
log.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('b[data-id]');
  if (b) force.value = b.dataset.id ?? '';
});

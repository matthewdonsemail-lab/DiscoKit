// The skills page: 24 skills from the wiki, each bound to log.db through /api/skill/:id.
import { esc } from '../utils/html.ts';
import { byId } from '../utils/dom.ts';
import { peopleList } from '../utils/text.ts';
import { ME } from '../constants/owner.ts';
import type { SkillEntry } from '../types/skills.ts';
import type { Hit, SearchResult, Stats } from '../types/api.ts';

const attrsEl = byId('attrs');
const panel = byId('panel');

const skills = (await (await fetch('skills/index.json')).json()) as SkillEntry[];
// Your levels, read from how you talk in log.db (engine/stats).
const stats = (await fetch('/api/stats').then((r) => r.json()).catch(() => null)) as Stats | null;
// With your thoughts' effects when the server gives them.
const lvl = (id: string) => stats?.levels?.[id] ?? stats?.skills?.[id]?.level;
const byAttr = Object.groupBy(skills, (s) => s.attribute);

attrsEl.innerHTML = Object.entries(byAttr)
  .map(
    ([attr, list = []]) => `
    <div class="attr ${attr}">
      <h2>${attr}${stats?.attributes?.[attr as keyof typeof byAttr] ? ` <b class="av">${stats.attributes[attr as keyof typeof byAttr]}</b>` : ''}</h2>
      <div class="grid">
        ${list
          .map((s) => `<button class="skill ${attr}" data-id="${s.id}" title="${esc(s.name)}"><img src="skills/${s.portrait}" alt="">${lvl(s.id) ? `<b class="lv">${lvl(s.id)}</b>` : ''}<span>${esc(s.name)}</span></button>`)
          .join('')}
      </div>
    </div>`,
  )
  .join('');

// The Thought Cabinet: the thoughts you've gained, internalizing or held.
const cab = stats?.cabinet ?? [];
attrsEl.insertAdjacentHTML('beforeend', `<div class="attr cabinet"><h2>Thought Cabinet</h2>${
  cab.length
    ? cab.map((t) => `<div class="thought ${t.state}"><b>${esc(t.name)}</b><span>${t.state === 'internalized' ? 'internalized' : `internalizing · ${t.turnsLeft} turns left`}</span><p>${esc(t.state === 'internalized' ? t.solution ?? t.problem : t.problem)}</p>${t.effects.filter((e) => e.when === (t.state === 'internalized' ? 'completion' : 'research')).map((e) => `<i>${esc(e.bonus)}</i>`).join(' ')}</div>`).join('')
    : '<p class="wait">Empty. Thoughts come from what you say, when one fits.</p>'
}</div>`);

function hitsHtml(hits: Hit[]) {
  if (!hits.length) return '<p class="wait">Nothing in log.db matched.</p>';
  return hits
    .map((h) => {
      const withText = peopleList(h.with ?? []);
      const where = [h.platform, h.place, withText ? `with ${withText}` : ''].filter(Boolean).join(' · ');
      return `<div class="hit">
        <div class="meta">${esc(h.at?.slice(0, 10))} · ${esc(where)}</div>
        ${h.lines.map((l) => `<p class="${ME.has(l.who ?? '') ? 'me' : ''}">${l.who ? `<b>${esc(ME.has(l.who) ? 'You' : l.who)}</b> — ` : ''}${esc(l.text)}</p>`).join('')}
      </div>`;
    })
    .join('');
}

// Your level in a skill, and the messages of yours that most show it.
function sheetOf(s: SkillEntry) {
  const st = stats?.skills?.[s.id];
  if (!stats || !st) return '';
  const pips = Array.from({ length: 6 }, (_, i) => `<i class="${i < st.level ? 'on' : ''}"></i>`).join('');
  const why = st.evidence.length
    ? st.evidence.map((e) => `<p class="me">${esc(e.text)} <span class="when">${esc(e.at)} · ${esc(e.platform)}</span></p>`).join('')
    : '<p class="wait">Nothing of yours shows it much.</p>';
  return `<div class="sheet ${s.attribute}">
      <div class="lvrow"><span>Your level</span><span class="pips">${pips}</span><b>${st.level}</b></div>
      <div class="lvnote">${st.share}% of your ${stats.messages.toLocaleString()} messages go its way, ${st.lift}× as often as the people you talk with.</div>
      <h4>Why: what you've said</h4>${why}
    </div><h4 class="bound">Your conversations it's bound to</h4>`;
}

// Only the latest search writes the panel; an older one that comes back late is dropped.
let current = 0;
async function load(url: string, head: string) {
  const mine = ++current;
  panel.innerHTML = `${head}<p class="wait">Searching log.db…</p>`;
  const r = (await (await fetch(url)).json()) as SearchResult;
  if (mine !== current) return;
  if (r.error) return (panel.innerHTML = `${head}<p class="wait">Search failed: ${esc(r.error)}</p>`);
  panel.innerHTML = `${head}${r.query && r.skill ? `<p class="q">bound by: “${esc(r.query)}”</p>` : ''}${hitsHtml(r.hits)}`;
}

attrsEl.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLElement>('.skill');
  if (!btn) return;
  document.querySelectorAll('.skill.on').forEach((b) => b.classList.remove('on'));
  btn.classList.add('on');
  const s = skills.find((x) => x.id === btn.dataset.id);
  if (!s) throw new TypeError(`No skill ${btn.dataset.id}`); // as before: an unknown id fails here
  history.replaceState(null, '', `#${s.id}`);
  const head = `<div class="who ${s.attribute}">
      <img src="skills/${s.portrait}" alt="">
      <div>
        <h3>${esc(s.name)}</h3>
        <div class="tag">${esc(s.tagline)}</div>
        <div class="desc">${esc(s.description)}</div>
        <div class="src"><a href="${esc(s.source)}" target="_blank" rel="noreferrer">from the Disco Elysium wiki</a></div>
      </div>
    </div>${sheetOf(s)}`;
  load(`/api/skill/${s.id}?limit=8`, head);
});

byId('search').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = byId<HTMLInputElement>('q').value.trim();
  if (!q) return;
  document.querySelectorAll('.skill.on').forEach((b) => b.classList.remove('on'));
  load(`/api/search?q=${encodeURIComponent(q)}&limit=10`, `<h3>“${esc(q)}”</h3>`);
});

const start = location.hash.slice(1);
if (start) document.querySelector<HTMLElement>(`.skill[data-id="${CSS.escape(start)}"]`)?.click();

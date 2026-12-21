// The pairs page: lists data/pairs.json, each skill's game lines next to the messages they matched.
import { esc } from '../utils/html.ts';
import { byId } from '../utils/dom.ts';
import { peopleList } from '../utils/text.ts';
import type { ChatLine, SkillPairs } from '../types/pairs.ts';

const id = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');

const list = byId('list');
const res = await fetch('data/pairs.json');
if (!res.ok) {
  list.innerHTML = '<p class="empty">No pairs yet. Run: C:/Python312/python.exe scripts/pairSkills.py</p>';
} else {
  const skills = (await res.json()) as SkillPairs[];

  byId('nav').innerHTML = skills
    .map((s) => `<a class="${s.attribute} ${s.pairs.length ? '' : 'none'}" href="#${id(s.skill)}">${esc(s.skill)} ${s.pairs.length}</a>`)
    .join('');

  const said = (l: ChatLine | null) => (l ? `<div class="ctx"><b>${esc(l.who)}</b> — ${esc(l.text)}</div>` : '');
  const chat = (lines: ChatLine[], cls = '') => lines.map((l) => `<p class="${l.who === 'You' ? 'me' : ''} ${cls}"><b>${esc(l.who)}</b> — ${esc(l.text)}</p>`).join('');

  list.innerHTML = skills
    .map((s) => {
      const pairs = s.pairs
        .map((p) => {
          const g = p.game;
          const y = p.you;
          const withText = peopleList(y.with ?? []);
          return `<div class="pair">
            <div class="sit"><b>${esc(p.situation)}</b> · shared words: ${esc(p.sharedWords.join(', '))}</div>
            <div class="game">
              <div class="conv">${esc(g.conversation)}</div>
              ${said(g.before)}
              <div class="line"><b class="${s.attribute}">${esc(s.skill)}</b> — ${esc(g.text)}</div>
              ${said(g.after)}
            </div>
            <div class="you">
              <div class="meta">${esc((y.at ?? '').slice(0, 10))} · ${esc(y.platform)}${y.place ? ` · ${esc(y.place)}` : ''}${withText ? ` · with ${esc(withText)}` : ''}</div>
              ${chat(y.lines)}
              ${y.before.length || y.after.length ? `<details><summary>context</summary><div class="around">${chat(y.before)}<p>· · ·</p>${chat(y.after)}</div></details>` : ''}
            </div>
          </div>`;
        })
        .join('');
      return `<section class="skill" id="${id(s.skill)}">
        <div class="head ${s.attribute}"><img src="skills/${id(s.skill)}.png" alt=""><h2>${esc(s.skill)}</h2><span>${esc(s.attribute)} · ${s.pairs.length} pairs</span></div>
        ${pairs || '<p class="empty">No pairs where both sides landed on the same situation.</p>'}
      </section>`;
    })
    .join('');

  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

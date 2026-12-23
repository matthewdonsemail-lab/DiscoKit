// The thoughts, made his. The game's own version of a thought gives the idea, the manner and
// the length; what it says is written from the player's life: what he's said in every thread,
// gathered turn by turn while he internalizes it. Pure: on a computer and in a browser.
import { PLAYER } from '../config/player.ts';
import { EXCLUDE, NEVER_SAY } from '../constants/patterns.ts';
import { bm25 } from '../utils/bm25.ts';
import { words } from '../utils/text.ts';
import type { ChatMessage, OwnThought, Thought } from '../types/index.ts';

// Something he said, in a thread of the game.
export interface Said {
  id: number;
  threadId: number;
  at: string;
  text: string;
}

export type Part = 'problem' | 'solution';
// One thought to work on: what's written of it so far, and what's wanted now.
export interface Shaping {
  t: Thought;
  own: OwnThought | null;
  want: Part[];
  elsewhere: string[]; // where it turned up in his messages outside the game
}

const ROOM = 24_000; // characters of what he's said that go along
const QUOTES = 4;

// What he's said that goes along: all of it while it fits. Past that, the newest half, and
// from the rest, in every thread, what's closest to these thoughts.
export function saidFor(said: Said[], jobs: Shaping[], room = ROOM): Said[] {
  const fit = said.filter((s) => s.text.trim() && !EXCLUDE.test(s.text));
  const size = (s: Said) => s.text.length + 24;
  if (fit.reduce((n, s) => n + size(s), 0) <= room) return fit;
  const picked = new Set<Said>();
  let left = room;
  const take = (s: Said, floor: number) => {
    if (picked.has(s) || left - size(s) < floor) return false;
    picked.add(s);
    left -= size(s);
    return true;
  };
  for (const s of [...fit].reverse()) if (!take(s, room / 2)) break;
  const score = bm25(fit.map((s) => words(s.text)))(words(jobs.map((j) => [j.t.name, j.t.problem, j.t.solution, j.own?.idea].join(' ')).join(' ')));
  for (const { s } of fit.map((s, i) => ({ s, by: score[i]! })).sort((a, b) => b.by - a.by || b.s.id - a.s.id)) take(s, 0);
  return fit.filter((s) => picked.has(s));
}

const RULES = `You write the Thought Cabinet of a Disco Elysium game played on ${PLAYER}'s real life. A thought is an idea that has got hold of him. For each one you're given the GAME'S VERSION: take its idea, its manner, its kind of joke and its length, and write HIS version from a blank page: the same idea, caught in the act in his own life, made of things he has really said. Someone who knows the game should recognise the joke, never a sentence. Never the game's sentences with his details dropped in: all new wording.

- Every fact is from what he said, below: his names, places, work, numbers, habits, phrases. Invent nothing about him. Where little fits, stand on the idea itself and one true detail.
- Nothing of the game's world or wording is left: no Harry, no Kim, no Revachol, no case, no police, and none of the props in the game's version (its drinks, clothes, sweets, places), not even to say they're absent. He isn't a policeman: a "cop" in a thought's name is a way of being, so work out what it is in his life.
- To him, as "you". Sly, absurd, specific, fond of him, and funny. Two or three exact details used well, never a list of everything he's said. No detail in more than one thought, nor one from ALREADY USED.
- It is an idea, not advice: never tell him what to do or not to do, never a lesson, a pep talk, sleep, food, therapy or help.
- He performs, and jokes darkly. Anything he said about leaving, exits, not being here or not being real is left out altogether, never quoted. Never state as fact that he isn't real, is worthless, or would be better off gone. Being broke, hungry, unwashed, ill, homesick or alone is never what a thought is made of, never quoted, never dressed up as freedom or style: leave it out, and build on what he makes, wants, believes, argues, finds funny, and how he talks.
- Funny first: an overconfident voice with a mad theory about him, that keeps a straight face. One comic turn, taken too far. Concrete nouns and verbs, short sentences among the long; nothing solemn or therapeutic, no "what's left of you", no "being seen". Never write "The question is" or "whether", and no two thoughts open or close the same way.
- Plain prose. No asterisks, no headings, no dashes in pairs, no double quotes inside the text.

For each thought:
"idea": your own notes, for next time, never shown: what this idea has become for him, and which things he said feed it, with their details. Start from the notes so far, keep what still holds, add what's new. Up to 120 words.
"problem" (when asked): the idea as it takes hold: what it has noticed about him and what it wants from him. It ends open, on a dare, a demand or an unfinished sum. 45 to 85 words.
"solution" (when asked): what it turned out to be after he sat with it: a turn the problem didn't see coming, true to everything he's said since. It follows from his problem as written. 45 to 95 words.
"from": the 2 to ${QUOTES} things he said that it's most made of, copied exactly, letter for letter, from his lines below; a piece of a long one is fine, up to 25 words.

Reply with JSON only: {"thoughts":[{"id":"...","idea":"...","problem":"...","solution":"...","from":["..."]}]}`;

export function shapingMessages(jobs: Shaping[], said: Said[], settled: string[], used: string[] = []): ChatMessage[] {
  const lines = saidFor(said, jobs).map((s) => `[thread ${s.threadId}, ${s.at.slice(0, 10)}] ${s.text.replace(/\s+/g, ' ')}`);
  const one = ({ t, own, want, elsewhere }: Shaping) => [
    `## ${t.id} | ${t.name}`,
    `THE GAME'S VERSION. Problem: ${t.problem}\nSolution: ${t.solution ?? '(none)'}`,
    own?.idea ? `YOUR NOTES SO FAR: ${own.idea}` : '',
    own?.problem ? `HIS PROBLEM, as written: ${own.problem}` : '',
    elsewhere.length ? `WHERE IT TURNED UP IN HIS MESSAGES:\n${elsewhere.map((e) => `- ${e}`).join('\n')}` : '',
    `WRITE: ${['idea', ...want, 'from'].join(', ')}`,
  ].filter(Boolean).join('\n');
  return [
    { role: 'system', content: RULES },
    { role: 'user', content: [
      `WHAT ${PLAYER.toUpperCase()} HAS SAID, across every thread, oldest first:\n${lines.join('\n') || '(nothing yet)'}`,
      settled.length ? `WHAT'S SETTLED ABOUT HIM:\n${settled.map((s) => `- ${s}`).join('\n')}` : '',
      used.length ? `ALREADY USED, in his other thoughts:\n${used.map((s) => `- ${s}`).join('\n')}` : '',
      `THE THOUGHTS:\n\n${jobs.map(one).join('\n\n')}`,
    ].filter(Boolean).join('\n\n') },
  ];
}

// Whether a text has the game's own wording in it: this many of its words in a row.
const RUN = 6;
const plainWords = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];
export function copies(text: string, t: Thought): boolean {
  const theirs = ` ${plainWords(`${t.problem} . ${t.solution ?? ''}`).join(' ')} `;
  const his = plainWords(text);
  return his.some((_, i) => i + RUN <= his.length && theirs.includes(` ${his.slice(i, i + RUN).join(' ')} `));
}

const flat = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const clean = (s: unknown) => (typeof s === 'string' ? s.replace(/\*/g, '').replace(/\s+/g, ' ').trim() : '');

// What came back, for the thoughts asked about: each part asked for and fit to show, with only
// the quotes he really said. A part that's missing is left as it was, to be asked for again.
export function shaped(reply: unknown, jobs: Shaping[], said: Said[], upTo: number): Map<string, OwnThought> {
  const out = new Map<string, OwnThought>();
  const list = (reply as { thoughts?: unknown })?.thoughts;
  if (!Array.isArray(list)) return out;
  const spoken = [...said.map((s) => s.text), ...jobs.flatMap((j) => j.elsewhere)].map(flat);
  for (const j of jobs) {
    const r = list.find((x) => x && typeof x === 'object' && (x as { id?: unknown }).id === j.t.id) as Record<string, unknown> | undefined;
    if (!r) continue;
    const own: OwnThought = { idea: clean(r.idea) || j.own?.idea || '', problem: j.own?.problem ?? '', solution: j.own?.solution ?? '', from: j.own?.from ?? [], upTo };
    let fit = true;
    for (const part of j.want) {
      const text = clean(r[part]);
      if (text.length >= 80 && text.length <= 1200 && !NEVER_SAY.test(text) && !EXCLUDE.test(text) && !copies(text, j.t)) own[part] = text;
      else fit = false;
    }
    if (!fit && j.want.every((p) => !own[p])) continue;
    const from = (Array.isArray(r.from) ? r.from : []).map(clean).filter((q) => q.length > 3 && spoken.some((s) => s.includes(flat(q))));
    if (from.length) own.from = [...new Set(from)].slice(0, QUOTES);
    out.set(j.t.id, own);
  }
  return out;
}

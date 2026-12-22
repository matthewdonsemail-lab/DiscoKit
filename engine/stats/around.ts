// What your messages say around one skill's subject (themes.ts), for INFO on the character
// page: how much you bring it up and whether that's changing, who with, the latest you said,
// and what was promised around it. Read straight from log.db; nothing is sent anywhere.
import { DatabaseSync } from 'node:sqlite';
import { THEMES } from './themes.ts';
import { cleanText } from './compute.ts';
import { rows } from '../utils/sqlite.ts';

type Row = { text: string; ms: number; mine: number; chatId: string; name: string | null; kind: string; platform: string };
type Promised = { slot: string; text: string; at: string; who: string | null };
type Quote = { text: string; at: string; to: string | null; platform: string };

export interface SkillAround {
  messages: number; // yours, all told
  about: number; // yours that touch it
  months: { month: string; share: number }[]; // % of yours that touch it, a month at a time
  people: { name: string; you: number; them: number }[]; // who it comes up with more than usual
  words: { word: string; n: number }[]; // what sets it off
  said: Quote[]; // the latest you said
  heard: Quote[]; // the latest said to you
  youPromised: { text: string; who: string | null; at: string }[];
  theyPromised: { text: string; who: string | null; at: string }[];
}

// The messages, kept a few minutes: INFO is read a skill after another.
const KEEP = 5 * 60e3;
let held: { from: string; mine: Row[]; others: Row[]; promised: Promised[]; timer: ReturnType<typeof setTimeout> } | null = null;

function messagesOf(logDb: string) {
  if (held?.from === logDb) return held;
  const db = new DatabaseSync(logDb, { readOnly: true });
  try {
    const all = rows<Row>(db.prepare('select m.text, m.sentAtMs ms, m.fromOwner mine, m.chatId, c.name, c.kind, m.senderPlatform platform from messages m join chats c on c.chatId = m.chatId where length(m.text) > 3 order by m.sentAtMs'))
      .map((r) => ({ ...r, text: cleanText(r.text) }))
      .filter((r) => r.text.length > 3);
    let promised: Promised[] = [];
    try {
      promised = rows<Promised>(db.prepare("select f.slot, f.text, substr(f.validFrom, 1, 10) at, (select m.senderLabel from messages m where m.senderPlatform = f.platform and m.senderUserId = f.userId and m.fromOwner = 0 and m.senderLabel is not null order by m.seq desc limit 1) who from personFacts f where f.slot in ('promisedByOwner', 'promisedByThem') and f.confidence >= 0.9 and f.validTo is null order by f.validFrom desc"));
    } catch { /* an older log, without facts */ }
    const timer = setTimeout(() => (held = null), KEEP);
    timer.unref?.();
    held = { from: logDb, mine: all.filter((r) => r.mine), others: all.filter((r) => !r.mine), promised, timer };
    return held;
  } finally {
    db.close();
  }
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
// Worth quoting: a sentence, not a word or an essay.
const quotable = (t: string) => t.length >= 25 && t.length <= 240;

export function skillAround(logDb: string, id: string, name: string): SkillAround {
  const { mine, others, promised } = messagesOf(logDb);
  const source = `\\b(?:${THEMES[id] ?? name.toLowerCase()})`;
  const touches = new RegExp(source, 'i');
  const yours = mine.filter((r) => touches.test(r.text));
  const theirs = others.filter((r) => touches.test(r.text));

  // The last twelve months you wrote in, this one included.
  const perMonth = new Map<string, [number, number]>();
  const count = (list: Row[], i: 0 | 1) => {
    for (const r of list) {
      const k = day(r.ms).slice(0, 7);
      const m = perMonth.get(k) ?? [0, 0];
      m[i]++;
      perMonth.set(k, m);
    }
  };
  count(mine, 0);
  count(yours, 1);
  const months = [...perMonth].filter(([, [all]]) => all >= 50).sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([month, [all, hit]]) => ({ month, share: +((hit / all) * 100).toFixed(1) }));

  // Who it comes up with more than it does with everyone: by how far past the usual it is,
  // so whoever you talk to most isn't the answer for every skill.
  const chats = new Map<string, { name: string; all: number; you: number; them: number }>();
  for (const r of [...mine, ...others]) {
    if (r.kind !== 'dm' || !r.name) continue;
    const c = chats.get(r.chatId) ?? { name: r.name, all: 0, you: 0, them: 0 };
    c.all++;
    chats.set(r.chatId, c);
  }
  for (const r of yours) { const c = chats.get(r.chatId); if (c) c.you++; }
  for (const r of theirs) { const c = chats.get(r.chatId); if (c) c.them++; }
  const usual = (yours.length + theirs.length) / Math.max(1, mine.length + others.length);
  const past = (c: { all: number; you: number; them: number }) => (c.you + c.them - c.all * usual) / Math.sqrt(c.all * usual + 1);
  const people = [...chats.values()].filter((c) => c.you + c.them >= 4 && past(c) > 0).sort((a, b) => past(b) - past(a)).slice(0, 4).map(({ name, you, them }) => ({ name, you, them }));

  // Whole words, as you wrote them.
  const words = new Map<string, number>();
  const whole = new RegExp(`${source}\\w*`, 'gi');
  for (const r of yours) for (const w of new Set((r.text.match(whole) ?? []).map((x) => x.toLowerCase()))) words.set(w, (words.get(w) ?? 0) + 1);

  // The latest, one to a chat, so one conversation isn't all of it.
  const latest = (list: Row[], n: number): Quote[] => {
    const out: Quote[] = [];
    const seen = new Set<string>();
    for (let i = list.length - 1; i >= 0 && out.length < n; i--) {
      const r = list[i]!;
      if (seen.has(r.chatId) || !quotable(r.text)) continue;
      seen.add(r.chatId);
      out.push({ text: r.text, at: day(r.ms), to: r.name, platform: r.platform });
    }
    return out;
  };
  const vows = (slot: string) => promised.filter((p) => p.slot === slot && quotable(p.text) && touches.test(p.text)).slice(0, 3).map(({ text, who, at }) => ({ text, who, at }));

  return {
    messages: mine.length,
    about: yours.length,
    months,
    people,
    words: [...words].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([word, n]) => ({ word, n })),
    said: latest(yours, 3),
    heard: latest(theirs.filter((r) => r.kind === 'dm'), 2),
    youPromised: vows('promisedByOwner'),
    theyPromised: vows('promisedByThem'),
  };
}

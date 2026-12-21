// Your stats: every message you've sent (log.db, fromOwner) read against each
// skill's themes in a life, the way the game's skills show up in a person.
// Smoking, drinking and coffee raise Electrochemistry; lifting and fights raise
// Physical Instrument; facts and trivia raise Encyclopedia; and so on.
//
// A skill's level blends two readings, half each, onto 1 to 6 like the game:
//   - how much of what you say goes its way (your share, as a z-score across the 24)
//   - how much more you talk its way than the people you talk with (their messages in
//     the same log.db are the baseline: log of your share over theirs, as a z-score)
// The first alone makes everyone's day job their top skill; the second alone hides it
// when your friends share it. Each skill keeps the messages that most show it, as evidence.
import { DatabaseSync } from 'node:sqlite';
import { writeFileSync } from 'node:fs';
import { THEMES } from './themes.ts';
import { rows } from '../utils/sqlite.ts';
import type { Skill, Stats } from '../types/index.ts';

type Evidence = { text: string; at: string; platform: string; strength: number };

// A z-score for each value, across them all.
const zOf = (xs: number[]): number[] => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) || 1;
  return xs.map((x) => (x - m) / sd);
};

export function computeStats(logDb: string, skills: Skill[], out: string): Stats {
  const db = new DatabaseSync(logDb, { readOnly: true });
  const mine = rows<{ text: string; sentAt: string; senderPlatform: string }>(db.prepare('select text, sentAt, senderPlatform from messages where fromOwner = 1 and length(text) > 3'));
  const others = rows<{ text: string }>(db.prepare('select text from messages where fromOwner = 0 and length(text) > 3 order by random() limit 120000'));
  db.close();
  const res = Object.fromEntries(skills.map((s) => [s.id, new RegExp(`\\b(?:${THEMES[s.id] ?? s.name.toLowerCase()})`, 'gi')]));
  const counts: Record<string, number> = Object.fromEntries(skills.map((s) => [s.id, 0]));
  const evidence: Record<string, Evidence[]> = Object.fromEntries(skills.map((s) => [s.id, []]));
  for (const r of mine) {
    // What you said, not what you pasted: links, code and key=value lines out.
    const text = String(r.text).replace(/https?:\/\/\S+/g, ' ').replace(/```[\s\S]*?```|`[^`]*`/g, ' ').replace(/^\s*[A-Z_]{3,}=.*$/gm, ' ').trim();
    if (text.length < 4) continue;
    for (const s of skills) {
      const hits = text.match(res[s.id])?.length ?? 0;
      if (!hits) continue;
      counts[s.id] += Math.min(hits, 3); // a message counts a little more for more hits, not without limit
      const e = evidence[s.id];
      const strength = hits / Math.sqrt(text.length / 40 + 1);
      if (text.length < 280 && (e.length < 6 || strength > e[e.length - 1].strength)) {
        e.push({ text, at: String(r.sentAt).slice(0, 10), platform: r.senderPlatform, strength });
        e.sort((a, b) => b.strength - a.strength);
        e.length = Math.min(e.length, 6);
      }
    }
  }
  // The baseline: how often the people you talk with touch each skill.
  const base: Record<string, number> = Object.fromEntries(skills.map((s) => [s.id, 0]));
  for (const r of others) {
    const text = String(r.text).replace(/https?:\/\/\S+/g, ' ').replace(/```[\s\S]*?```|`[^`]*`/g, ' ');
    for (const s of skills) base[s.id] += Math.min(text.match(res[s.id])?.length ?? 0, 3);
  }
  // Your lift over them per skill, as z-scores, onto 1..6 (the game's range for a fresh character).
  const shares = skills.map((s) => counts[s.id] / mine.length);
  const lifts = skills.map((s, i) => Math.log((shares[i] + 1e-4) / (base[s.id] / Math.max(others.length, 1) + 1e-4)));
  const zShare = zOf(shares.map((x) => Math.log(x + 1e-4)));
  const zLift = zOf(lifts);
  const stats: Stats = {
    at: new Date().toISOString(),
    messages: mine.length,
    skills: Object.fromEntries(
      skills.map((s, i) => {
        const z = (zShare[i] + zLift[i]) / 2;
        const level = Math.max(1, Math.min(6, Math.round(3.5 + z * 1.4)));
        return [s.id, { name: s.name, attribute: s.attribute, level, z: +z.toFixed(2), share: +(shares[i] * 100).toFixed(2), lift: +Math.exp(lifts[i]).toFixed(2), evidence: evidence[s.id].map(({ strength: _, ...e }) => e) }];
      }),
    ),
  };
  // Attributes: the mean of their skills, as the game's 1..6.
  const byAttr: Record<string, number[]> = {};
  for (const s of Object.values(stats.skills)) (byAttr[s.attribute] ??= []).push(s.level);
  stats.attributes = Object.fromEntries(Object.entries(byAttr).map(([a, l]) => [a, Math.round(l.reduce((x, y) => x + y, 0) / l.length)]));
  writeFileSync(out, JSON.stringify(stats, null, 1));
  return stats;
}

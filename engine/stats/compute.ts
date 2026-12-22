// Who your messages say you'd start as: every message you've sent (log.db, fromOwner), and
// only yours, read against each skill's themes in a life. Smoking, drinking and coffee lean
// to Electrochemistry; lifting and fights to Physical Instrument; facts to Encyclopedia.
//
// It only suggests: the four attributes to begin with and a signature skill (game/sheet.ts),
// yours to change before you accept them. From there skills grow by playing. Each skill keeps
// the messages that most show it, as evidence.
import { DatabaseSync } from 'node:sqlite';
import { writeFileSync } from 'node:fs';
import { THEMES } from './themes.ts';
import { ATTRIBUTES, shareOut } from '../game/sheet.ts';
import { rows } from '../utils/sqlite.ts';
import type { Skill, Stats } from '../types/index.ts';

type Evidence = { text: string; at: string; platform: string; strength: number };

// A z-score for each value, across them all.
const zOf = (xs: number[]): number[] => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) || 1;
  return xs.map((x) => (x - m) / sd);
};

// What was said, not what was pasted: links, code and key=value lines out.
export const cleanText = (t: unknown): string => String(t).replace(/https?:\/\/\S+/g, ' ').replace(/```[\s\S]*?```|`[^`]*`/g, ' ').replace(/^\s*[A-Z_]{3,}=.*$/gm, ' ').trim();

export function computeStats(logDb: string, skills: Skill[], out: string): Stats {
  const db = new DatabaseSync(logDb, { readOnly: true });
  const mine = rows<{ text: string; sentAt: string; senderPlatform: string }>(db.prepare('select text, sentAt, senderPlatform from messages where fromOwner = 1 and length(text) > 3'));
  db.close();
  const res = Object.fromEntries(skills.map((s) => [s.id, new RegExp(`\\b(?:${THEMES[s.id] ?? s.name.toLowerCase()})`, 'gi')]));
  const counts: Record<string, number> = Object.fromEntries(skills.map((s) => [s.id, 0]));
  const evidence: Record<string, Evidence[]> = Object.fromEntries(skills.map((s) => [s.id, []]));
  for (const r of mine) {
    const text = cleanText(r.text);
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
  const shares = skills.map((s) => counts[s.id] / Math.max(mine.length, 1));
  const zShare = zOf(shares.map((x) => Math.log(x + 1e-4)));
  const stats: Stats = {
    at: new Date().toISOString(),
    messages: mine.length,
    skills: Object.fromEntries(
      skills.map((s, i) => {
        const z = zShare[i];
        const level = Math.max(1, Math.min(6, Math.round(3.5 + z * 1.4)));
        return [s.id, { name: s.name, attribute: s.attribute, level, z: +z.toFixed(2), share: +(shares[i] * 100).toFixed(2), evidence: evidence[s.id].map(({ strength: _, ...e }) => e) }];
      }),
    ),
  };
  // The attributes: twelve points, shared out by how your messages lean.
  const lean = (a: string) => { const l = Object.values(stats.skills).filter((s) => s.attribute === a); return l.reduce((n, s) => n + s.z, 0) / Math.max(l.length, 1); };
  stats.attributes = shareOut(Object.fromEntries(ATTRIBUTES.map((a) => [a, lean(a)])) as Parameters<typeof shareOut>[0]);
  writeFileSync(out, JSON.stringify(stats, null, 1));
  return stats;
}

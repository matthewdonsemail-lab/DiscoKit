// The cast: every line each skill speaks in the game (data/disco-api/disco.db), cleaned,
// with its audio clip, and a bm25 scorer over them.
import { DatabaseSync } from 'node:sqlite';
import { EXCLUDE } from '../constants/patterns.ts';
import { bm25 } from '../utils/bm25.ts';
import { clean, words } from '../utils/text.ts';
import { rows } from '../utils/sqlite.ts';
import type { Cast, CastEntry, ClipFor, Skill } from '../types/index.ts';

export function loadCast(gameDb: string, skills: Skill[], clipFor: ClipFor = () => null): Cast {
  const db = new DatabaseSync(gameDb, { readOnly: true });
  const actors = rows<{ id: number; name: string }>(db.prepare('select id, name from actors'));
  const titles = new Map(rows<{ id: number; title: string }>(db.prepare('select id, title from dialogues')).map((r) => [r.id, r.title]));
  const lines = rows<{ actor: number; conv: number; text: string }>(db.prepare('select actor, conversationid as conv, dialoguetext as text from dentries'));
  db.close();
  const cast: Cast = new Map();
  const tfs = new Map<string, Map<string, number>>();
  for (const s of skills) {
    const ids = new Set(actors.filter((a) => a.name === s.name || (s.name === 'Perception' && a.name.startsWith('Perception ('))).map((a) => a.id));
    const own = lines
      .filter((l) => ids.has(l.actor))
      .map((l) => ({ text: clean(l.text), conversation: titles.get(l.conv) ?? '', clip: clipFor(l.text, s.name) }))
      .filter((l) => words(l.text).length >= 3 && !EXCLUDE.test(l.text));
    const entry: CastEntry = { skill: s, lines: own, score: bm25(own.map((l) => words(l.text))), distinct: [] };
    cast.set(s.id, entry);
    const tf = new Map<string, number>();
    for (const l of own) for (const w of words(l.text)) tf.set(w, (tf.get(w) ?? 0) + 1);
    tfs.set(s.id, tf);
  }
  // Each skill's most distinctive words: frequent in its lines, rare in the others'.
  for (const s of skills) {
    const tf = tfs.get(s.id)!;
    cast.get(s.id)!.distinct = [...tf]
      .map(([w, f]): [string, number] => [w, f * Math.log(1 + skills.length / (1 + skills.filter((o) => o.id !== s.id && tfs.get(o.id)!.has(w)).length))])
      .sort((a, b) => b[1] - a[1])
      .map(([w]) => w)
      .filter((w) => /^[a-z]+$/.test(w))
      .slice(0, 60);
  }
  return cast;
}

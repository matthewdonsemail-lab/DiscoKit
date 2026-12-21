// The game's own timing: real runs of dialogue (disco.db's dlinks) where two or more skills
// talk over each other, three to six lines long. The punchiest ones first: a long build
// answered by a short line. One per conversation, the same set every time (so the prompt
// cache holds).
import { DatabaseSync } from 'node:sqlite';
import { EXCLUDE } from '../constants/patterns.ts';
import { clean } from '../utils/text.ts';
import { rows } from '../utils/sqlite.ts';
import type { Skill } from '../types/index.ts';

type Entry = { c: number; id: number; actor: number; t: string };

export function loadBeats(gameDb: string, skills: Skill[], want = 120): string[] {
  const db = new DatabaseSync(gameDb, { readOnly: true });
  const actors = new Map(rows<{ id: number; name: string }>(db.prepare('select id, name from actors')).map((a) => [a.id, a.name]));
  const entries = new Map(rows<Entry>(db.prepare('select conversationid c, id, actor, dialoguetext t from dentries')).map((e) => [`${e.c}:${e.id}`, e]));
  const next = new Map<string, string[]>();
  for (const l of rows<{ oc: number; od: number; dc: number; dd: number }>(db.prepare('select originconversationid oc, origindialogueid od, destinationconversationid dc, destinationdialogueid dd from dlinks'))) {
    const k = `${l.oc}:${l.od}`;
    if (!next.has(k)) next.set(k, []);
    next.get(k)!.push(`${l.dc}:${l.dd}`);
  }
  db.close();
  const names = skills.map((s) => s.name);
  const skillOf = (a: number): string | null => {
    const n = actors.get(a) ?? '';
    return names.find((s) => n === s || n.startsWith(`${s} (`)) ?? null;
  };
  const said = (e: Entry | undefined): e is Entry => !!e?.t && e.t.trim() !== '0' && e.t.length <= 260 && !EXCLUDE.test(e.t);
  const who = (e: Entry): string => skillOf(e.actor) ?? (actors.get(e.actor) === 'You' ? 'YOU' : actors.get(e.actor) ?? '?');
  const found: { conv: number; punch: number; text: string }[] = [];
  for (const [k, e] of entries) {
    if (!skillOf(e.actor) || !said(e)) continue;
    const chain = [e];
    let cur = k;
    for (let i = 0; i < 5; i++) {
      const n = next.get(cur);
      const nextEntry = n?.length === 1 ? entries.get(n[0]) : undefined;
      if (!n || !said(nextEntry)) break;
      chain.push(nextEntry);
      cur = n[0];
    }
    if (chain.length < 3 || new Set(chain.map((x) => skillOf(x.actor)).filter(Boolean)).size < 2) continue;
    // Build then punch: a long line answered by a short one, somewhere in the run.
    let punch = 0;
    for (let i = 1; i < chain.length; i++) if (chain[i - 1].t.length >= 110 && chain[i].t.length <= 70) punch = Math.max(punch, chain[i - 1].t.length - chain[i].t.length);
    found.push({ conv: e.c, punch, text: chain.map((x) => `${who(x)}: ${clean(x.t)}`).join('\n') });
  }
  const seen = new Set<number>();
  return found
    .sort((a, b) => b.punch - a.punch || a.text.localeCompare(b.text))
    .filter((b) => b.punch > 0 && !seen.has(b.conv) && seen.add(b.conv))
    .slice(0, want)
    .map((b) => b.text);
}

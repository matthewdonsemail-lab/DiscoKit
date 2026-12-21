// The game's runs of skills talking to each other: three or more skill lines in a row with
// no one else speaking, at least two different skills, like Volition and Electrochemistry
// arguing over whether Klaasje has got to you. About a thousand, from data/disco-api/disco.db.
import { DatabaseSync } from 'node:sqlite';
import { rows } from '../utils/sqlite.ts';
import type { Skill } from '../types/index.ts';
import type { Run } from '../prompt/runs.ts';

type Entry = { c: number; id: number; actor: number; t: string | null };

export function loadRuns(gameDb: string, skills: Skill[]): Run[] {
  const db = new DatabaseSync(gameDb, { readOnly: true });
  const actor = new Map(rows<{ id: number; name: string }>(db.prepare('select id, name from actors')).map((a) => [a.id, a.name]));
  const titles = new Map(rows<{ id: number; title: string }>(db.prepare('select id, title from dialogues')).map((d) => [d.id, d.title]));
  const entries = new Map(rows<Entry>(db.prepare('select conversationid c, id, actor, dialoguetext t from dentries')).map((e) => [`${e.c}:${e.id}`, e]));
  const next = new Map<string, string[]>();
  const prev = new Map<string, string[]>();
  for (const l of rows<{ oc: number; od: number; dc: number; dd: number }>(db.prepare('select originconversationid oc, origindialogueid od, destinationconversationid dc, destinationdialogueid dd from dlinks order by priority'))) {
    if (l.oc !== l.dc) continue;
    const a = `${l.oc}:${l.od}`, b = `${l.dc}:${l.dd}`;
    (next.get(a) ?? next.set(a, []).get(a)!).push(b);
    (prev.get(b) ?? prev.set(b, []).get(b)!).push(a);
  }
  db.close();
  const names = skills.map((s) => s.name);
  const skillOf = (id: number) => { const n = actor.get(id) ?? ''; return names.find((s) => n === s || n.startsWith(`${s} (`)) ?? null; };
  const said = (e?: Entry) => !!(e?.t && e.t.trim() !== '0');
  const text = (e: Entry) => e.t!.replace(/\s+/g, ' ').trim();

  const used = new Set<string>();
  const same = new Set<string>(); // the game repeats some runs on several branches
  const runs: Run[] = [];
  for (const [k, e] of entries) {
    if (used.has(k) || !skillOf(e.actor) || !said(e)) continue;
    // Back to where the run starts: the first skill line after someone else spoke.
    let start = k;
    for (let i = 0; i < 20; i++) {
      const p = prev.get(start)?.[0];
      if (!p) break;
      const x = entries.get(p);
      if (said(x) && !skillOf(x!.actor)) break;
      start = p;
    }
    // What was said just before it (what they're reacting to), and the run itself.
    let lead: { who: string; text: string } | null = null;
    const p = prev.get(start)?.[0];
    if (p) {
      const x = entries.get(p);
      if (said(x)) lead = { who: actor.get(x!.actor) ?? '?', text: text(x!) };
    }
    const keys: string[] = [];
    const seen = new Set<string>();
    let cur: string | undefined = start;
    while (cur && !seen.has(cur) && keys.length < 14) {
      seen.add(cur);
      const x = entries.get(cur);
      if (said(x)) {
        if (!skillOf(x!.actor)) break;
        keys.push(cur);
      }
      cur = next.get(cur)?.[0];
    }
    keys.forEach((x) => used.add(x));
    const lines = keys.map((x) => ({ who: skillOf(entries.get(x)!.actor)!, text: text(entries.get(x)!) }));
    if (lines.length < 3 || new Set(lines.map((l) => l.who)).size < 2) continue;
    const sig = lines.map((l) => l.text).join('\n');
    if (same.has(sig)) continue;
    same.add(sig);
    runs.push({ title: titles.get(e.c) ?? '', lead, lines });
  }
  return runs;
}

// The game's scenes, for how a moment unfolds (not what happens in it): around every line a
// skill speaks, the few lines that lead to it and the few that follow, with the choices the
// player is given on the way, and the conversation's own note on what's going on. About eight
// thousand of them, from every conversation in data/disco-api/disco.db.
import { DatabaseSync } from 'node:sqlite';
import { EXCLUDE } from '../constants/patterns.ts';
import { clean } from '../utils/text.ts';
import { rows } from '../utils/sqlite.ts';
import type { Skill } from '../types/index.ts';
import type { Scene, SceneLine } from '../prompt/scenes.ts';

type Entry = { c: number; id: number; actor: number; t: string };

export function loadScenes(gameDb: string, skills: Skill[]): Scene[] {
  const db = new DatabaseSync(gameDb, { readOnly: true });
  const actor = new Map(rows<{ id: number; name: string }>(db.prepare('select id, name from actors')).map((a) => [a.id, a.name]));
  const convs = new Map(rows<{ id: number; title: string; description: string | null }>(db.prepare('select id, title, description from dialogues')).map((c) => [c.id, c]));
  const entries = new Map(rows<Entry>(db.prepare('select conversationid c, id, actor, dialoguetext t from dentries')).map((e) => [`${e.c}:${e.id}`, e]));
  const next = new Map<string, string[]>();
  const prev = new Map<string, string[]>();
  for (const l of rows<{ oc: number; od: number; dc: number; dd: number }>(db.prepare('select originconversationid oc, origindialogueid od, destinationconversationid dc, destinationdialogueid dd from dlinks order by priority'))) {
    if (l.oc !== l.dc) continue; // within a conversation
    const a = `${l.oc}:${l.od}`, b = `${l.dc}:${l.dd}`;
    (next.get(a) ?? next.set(a, []).get(a)!).push(b);
    (prev.get(b) ?? prev.set(b, []).get(b)!).push(a);
  }
  db.close();
  const names = skills.map((s) => s.name);
  const skillOf = (id: number) => { const n = actor.get(id) ?? ''; return names.find((s) => n === s || n.startsWith(`${s} (`)) ?? null; };
  const said = (k?: string) => { const e = k ? entries.get(k) : undefined; return !!(e?.t && e.t.trim() !== '0' && !EXCLUDE.test(e.t)); };
  const lineOf = (k: string): SceneLine => {
    const e = entries.get(k)!;
    const skill = skillOf(e.actor);
    const who = skill ?? actor.get(e.actor) ?? '?';
    return { who, role: who === 'You' ? 'you' : skill ? 'skill' : 'other', text: clean(e.t) };
  };

  const used = new Set<string>();
  const scenes: Scene[] = [];
  for (const [k, e] of entries) {
    if (!skillOf(e.actor) || !said(k) || used.has(k)) continue;
    // Up to three lines leading to the skill's line, and up to five after, with the player's
    // choices where they're given one.
    const before: string[] = [];
    let cur = k;
    for (let i = 0; i < 6 && before.length < 3; i++) {
      const p = prev.get(cur)?.[0];
      if (!p) break;
      if (said(p)) before.unshift(p);
      cur = p;
    }
    const after: string[] = [];
    const choices = new Map<string, string[]>();
    const been = new Set([...before, k]); // the game's links loop back; never the same line twice
    cur = k;
    for (let i = 0; i < 10 && after.length < 5; i++) {
      const n = (next.get(cur) ?? []).filter((x) => !been.has(x));
      const yours = n.filter((x) => said(x) && actor.get(entries.get(x)!.actor) === 'You');
      if (yours.length > 1) choices.set(cur, yours.map((x) => clean(entries.get(x)!.t)));
      if (!n.length) break;
      cur = n[0];
      been.add(cur);
      if (said(cur)) after.push(cur);
    }
    const keys = [...before, k, ...after];
    const lines = keys.map((x) => ({ ...lineOf(x), ...(choices.has(x) ? { choices: choices.get(x) } : {}) }));
    if (lines.length < 4 || new Set(lines.map((l) => l.who)).size < 2) continue;
    keys.forEach((x) => used.add(x));
    const conv = convs.get(e.c);
    scenes.push({ conv: e.c, title: conv?.title ?? '', situation: clean(conv?.description ?? ''), lines });
  }
  return scenes;
}

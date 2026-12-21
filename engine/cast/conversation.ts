// A whole conversation from the game, raw, as the writer reads it: every line in the order
// the game reaches it (from where it starts, following its links by priority), each with its
// speaker, its passive check, its white or red check and what shifts the odds, the condition
// that shows it, the script it runs, its alternate lines and where it leads. Nothing cut.
import { DatabaseSync } from 'node:sqlite';
import { rows } from '../utils/sqlite.ts';

type Entry = { id: number; title: string; t: string | null; actor: number; conversant: number; pass: number; isgroup: number; cond: string | null; script: string | null };

const cache = new Map<number, string>();

export function conversationText(gameDb: string, conv: number): string {
  const hit = cache.get(conv);
  if (hit != null) return hit;
  const db = new DatabaseSync(gameDb, { readOnly: true });
  try {
    const actor = new Map(rows<{ id: number; name: string }>(db.prepare('select id, name from actors')).map((a) => [a.id, a.name]));
    const d = db.prepare('select title, description from dialogues where id = ?').get(conv) as { title: string; description: string | null } | undefined;
    const entries = new Map(rows<Entry>(db.prepare('select id, title, dialoguetext t, actor, conversant, difficultypass pass, isgroup, conditionstring cond, userscript script from dentries where conversationid = ?'), conv).map((e) => [e.id, e]));
    const links = new Map<number, { c: number; d: number }[]>();
    for (const l of rows<{ o: number; c: number; d: number }>(db.prepare('select origindialogueid o, destinationconversationid c, destinationdialogueid d from dlinks where originconversationid = ? order by priority, rowid'), conv))
      (links.get(l.o) ?? links.set(l.o, []).get(l.o)!).push({ c: l.c, d: l.d });
    const checks = new Map(rows<{ id: number; isred: number; difficulty: number; flagname: string | null; skilltype: string }>(db.prepare('select dialogueid id, isred, difficulty, flagname, skilltype from checks where conversationid = ?'), conv).map((c) => [c.id, c]));
    const mods = new Map<number, string[]>();
    for (const m of rows<{ id: number; variable: string; modifier: number; tooltip: string }>(db.prepare('select dialogueid id, variable, modifier, tooltip from modifiers where conversationid = ?'), conv))
      (mods.get(m.id) ?? mods.set(m.id, []).get(m.id)!).push(`${m.modifier > 0 ? '+' : ''}${m.modifier} "${m.tooltip}" (${m.variable})`);
    const alts = new Map<number, string[]>();
    for (const a of rows<{ id: number; condition: string; line: string }>(db.prepare('select dialogueid id, condition, alternateline line from alternates where conversationid = ?'), conv))
      (alts.get(a.id) ?? alts.set(a.id, []).get(a.id)!).push(`if ${a.condition}: ${a.line}`);

    // The game's order: from each start (a line nothing here leads to), depth first by priority.
    const incoming = new Set<number>();
    for (const ls of links.values()) for (const l of ls) if (l.c === conv) incoming.add(l.d);
    const starts = [...entries.keys()].filter((id) => !incoming.has(id)).sort((a, b) => a - b);
    const order: number[] = [];
    const seen = new Set<number>();
    const stack = [...starts].reverse();
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id) || !entries.has(id)) continue;
      seen.add(id);
      order.push(id);
      const next = (links.get(id) ?? []).filter((l) => l.c === conv).map((l) => l.d);
      for (const n of [...next].reverse()) if (!seen.has(n)) stack.push(n);
    }
    for (const id of [...entries.keys()].sort((a, b) => a - b)) if (!seen.has(id)) order.push(id); // unreachable ones last

    const said = (t: string | null) => !!t && t.trim() !== '0';
    const out: string[] = [`CONVERSATION ${conv}: ${d?.title ?? ''}`];
    if (d?.description?.trim()) out.push(`What's going on: ${d.description.replace(/\s+/g, ' ').trim()}`);
    for (const id of order) {
      const e = entries.get(id)!;
      const who = e.isgroup ? 'HUB' : (actor.get(e.actor) ?? '?');
      const c = checks.get(id);
      const tags = [
        e.pass ? `passive ${e.pass}` : '',
        c ? `${c.isred ? 'RED' : 'WHITE'} CHECK ${c.skilltype} ${c.difficulty}${c.flagname ? `, sets ${c.flagname}` : ''}` : '',
      ].filter(Boolean);
      out.push(`[${id}] ${who}${tags.length ? ` {${tags.join('; ')}}` : ''}: ${said(e.t) ? e.t!.replace(/\s+/g, ' ').trim() : `(${e.title})`}`);
      if (e.cond?.trim()) out.push(`    shown if: ${e.cond.replace(/\s+/g, ' ').trim()}`);
      if (e.script?.trim()) out.push(`    does: ${e.script.replace(/\s+/g, ' ').trim()}`);
      for (const m of mods.get(id) ?? []) out.push(`    odds: ${m}`);
      for (const a of alts.get(id) ?? []) out.push(`    alternate: ${a.replace(/\s+/g, ' ')}`);
      const next = links.get(id) ?? [];
      if (next.length) out.push(`    → ${next.map((l) => (l.c === conv ? String(l.d) : `conversation ${l.c} [${l.d}]`)).join(', ')}`);
    }
    const text = out.join('\n');
    cache.set(conv, text);
    return text;
  } finally {
    db.close();
  }
}

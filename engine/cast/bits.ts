// The game's exchanges each turn shape (constants/shapes.ts), belief (constants/beliefs.ts)
// and situation (constants/situations.ts) was read from, in the game's own words, by its id. Read from data/disco-api/disco.db, so none of it is in the code.
import { DatabaseSync } from 'node:sqlite';
import { SHAPES_ONE, SHAPES_PLAY, SHAPES_QUIET } from '../constants/shapes.ts';
import { BELIEFS } from '../constants/beliefs.ts';
import { FAILED, SITUATIONS } from '../constants/situations.ts';
import { MENUS } from '../constants/choices.ts';
import { rows } from '../utils/sqlite.ts';

export type Bits = Record<string, string[]>;

const cache = new Map<string, Bits>();

export function loadBits(gameDb: string): Bits {
  const hit = cache.get(gameDb);
  if (hit) return hit;
  const db = new DatabaseSync(gameDb, { readOnly: true });
  try {
    const actor = new Map(rows<{ id: number; name: string }>(db.prepare('select id, name from actors')).map((a) => [a.id, a.name]));
    const line = db.prepare('select actor, dialoguetext t from dentries where conversationid = ? and id = ?');
    const out: Bits = {};
    for (const s of [...SHAPES_PLAY, ...SHAPES_QUIET, ...SHAPES_ONE, ...BELIEFS.map((b) => ({ id: b.id, from: [...b.from, ...b.people] })), ...SITUATIONS, FAILED, MENUS])
      out[s.id] = s.from.map(([conv, ids]) =>
        ids
          .map((id) => line.get(conv, id) as { actor: number; t: string | null } | undefined)
          .filter((e): e is { actor: number; t: string } => !!e?.t && e.t.trim() !== '0')
          .map((e) => `${(actor.get(e.actor) ?? '?').toUpperCase()}: ${e.t.replace(/\s+/g, ' ').trim()}`)
          .join('\n'));
    cache.set(gameDb, out);
    return out;
  } finally {
    db.close();
  }
}

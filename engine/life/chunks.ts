// Your conversations, from log.db: gathered for the prefix, the latest, and formatted.
import { DatabaseSync } from 'node:sqlite';
import { EXCLUDE } from '../constants/patterns.ts';
import { LIFE_TOKENS } from '../constants/context.ts';
import { LOG_DB } from '../constants/owner.ts';
import { whois } from '../people/whois.ts';
import { rows } from '../utils/sqlite.ts';
import { day } from '../utils/text.ts';
import { localStamp } from '../prompt/now.ts';
import { hasLocalDb } from '../logAccess/status.ts';
import type { Cast } from '../types/index.ts';

interface Chunk {
  id?: number;
  platform: string;
  at: string | null;
  withWho: string;
  text: string;
}

// A conversation the player is in: one of its lines is from one of their own accounts, on its platform.
const mine = (r: Chunk) => { const w = whois(); return [...r.text.matchAll(/^@([^:]+):/gm)].some((m) => w.isOwner(r.platform, m[1])) && !EXCLUDE.test(r.text); };

// One conversation as a line: [date platform with who] <player>: ... / them: ...
export function formatChunk(r: Chunk, when: (at: string | null) => string = day): string {
  let who: string[] = [];
  try {
    who = JSON.parse(r.withWho) as string[];
  } catch {}
  const text = r.text
    .split('\n')
    .filter((l) => !/^\(\d+ more line/.test(l))
    .map((l) => l.replace(/^@([^:]+):/, (_, h: string) => `${whois().nameOf(r.platform, h)}:`))
    .join(' / ');
  return `[${when(r.at)} ${r.platform}${who.length ? ` with ${who.slice(0, 3).map((h) => whois().nameOf(r.platform, h.replace(/^@/, ''))).join(', ')}` : ''}] ${text}`;
}

// Your life for the prefix: each skill's best-matching conversations, taken in turn
// across all 24 so every skill's themes are there, until the budget is used.
// Without log.db on this computer (hosted log), there's no life prefix: each turn's search
// brings your messages instead.
export function gatherLife(cast: Cast): string[] {
  if (!hasLocalDb()) return [];
  const log = new DatabaseSync(LOG_DB, { readOnly: true });
  // Ranked by row first, and only as deep as the budget could use: reading 6,000 whole
  // conversations for each of the 24 held the game up for 20 seconds after every start.
  const q = log.prepare(
    `with best as materialized (select rowid as id, rank as score from searchChunksText where searchChunksText match ? order by rank limit ${Math.min(6000, Math.ceil(LIFE_TOKENS / 50))})
     select c.rowId as id, c.platform, c.at, c.withWho, c.text from best join searchChunks c on c.rowId = best.id order by best.score`,
  );
  const lists = [...cast.values()].map((c) => rows<Chunk>(q, c.distinct.map((w) => `"${w}"`).join(' OR ')).filter(mine));
  log.close();
  const budget = LIFE_TOKENS * 4;
  const seen = new Set<number | undefined>();
  const picked: [string, string][] = [];
  let used = 0;
  for (let i = 0; used < budget && lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      const r = l[i];
      if (!r || seen.has(r.id)) continue;
      const entry = formatChunk(r);
      if (used + entry.length > budget) break;
      seen.add(r.id);
      used += entry.length;
      picked.push([r.at ?? '', entry]);
    }
  }
  return picked.sort((a, b) => a[0].localeCompare(b[0])).map(([, e]) => e);
}

// Your latest conversations anywhere, newest first.
export function latest(n = 25): string[] {
  if (!hasLocalDb()) return [];
  const log = new DatabaseSync(LOG_DB, { readOnly: true });
  const found = rows<Chunk>(log.prepare('select platform, at, withWho, text from searchChunks order by at desc limit 400'));
  log.close();
  return found.filter(mine).slice(0, n).map((r) => formatChunk(r, localStamp)); // to the minute, on his clock
}

// The people the player talks to, from log's database (~/.logCli/log.db), with their profile
// pictures: who can be named in a line or a plan, and the picture to show beside the name.
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { OWNER_HANDLES, PLAYER_ALIASES } from '../../../engine/config/index.ts';

export const LOG_DB = resolve(homedir(), '.logCli/log.db');
const OWNER = OWNER_HANDLES; // set in .env.local (engine/config/player.ts)
// Names that are also ordinary words or are his own: never matched as a person.
const SKIP = new Set([...PLAYER_ALIASES, 'a', 'i', 'me', 'you', 'bot', 'vibe bot', 'admin', 'user', 'unknown', 'deleted user', 'the', 'and', 'man', 'bro', 'mate', 'king', 'god', 'boss', 'logic', 'drama', 'empathy', 'authority', 'volition', 'endurance', 'composure', 'perception', 'shivers', 'suggestion', 'rhetoric', 'encyclopedia', 'interfacing', 'savoir faire', 'hand/eye coordination', 'reaction speed', 'half light', 'inland empire', 'electrochemistry', 'conceptualization', 'visual calculus', 'esprit de corps', 'pain threshold', 'physical instrument']);

export type Person = { key: string; exact: boolean; label: string; hash: string; platform: string; n: number };
let cache: { at: number; people: Person[] } | null = null;

export function people(): Person[] {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.people;
  if (!existsSync(LOG_DB)) return []; // hosted log: no local database to read people from
  const db = new DatabaseSync(LOG_DB, { readOnly: true });
  try {
    // Everyone with a picture who has written to him (or is a named person in log), busiest first.
    const rows = db.prepare(`
      select i.platform, i.handle, i.displayName, i.personId, pr.name personName, p.avatarHash hash,
        (select count(*) from messages m where m.senderPlatform = i.platform and m.senderUserId = i.userId and m.fromOwner = 0) n
      from identities i join identityProfiles p using (platform, userId)
      left join persons pr on pr.personId = i.personId
      where p.avatarHash is not null`).all() as { platform: string; handle: string | null; displayName: string | null; personId: string | null; personName: string | null; hash: string; n: number }[];
    const out = new Map<string, Person>();
    const add = (name: string | null | undefined, r: (typeof rows)[number], label: string) => {
      const key = String(name ?? '').trim();
      if (key.length < 3 || SKIP.has(key.toLowerCase()) || OWNER.includes(key)) return;
      // A lower-case handle (coolcat, nightowl) is matched in any case; a name only capitalised
      // (Mandeep, Tin), so the word "tin" isn't Tin.
      const exact = key !== key.toLowerCase() || key.length < 5;
      const k = key.toLowerCase();
      const had = out.get(k);
      if (!had || had.n < r.n) out.set(k, { key, exact, label, hash: r.hash, platform: r.platform, n: r.n });
    };
    for (const r of rows) {
      if (r.n < 5 && !r.personId) continue; // only people he's actually talked with
      if (OWNER.includes(r.handle ?? '')) continue;
      const label = r.personName || r.displayName || r.handle || '';
      add(r.handle, r, label);
      add(r.displayName, r, label);
      add(r.personName, r, label);
      // First names too (Mandeep from "Mandeep Singh"), when it's a real word-like name.
      for (const full of [r.displayName, r.personName]) {
        const first = String(full ?? '').split(/\s+/)[0];
        if (first && first !== full && /^[A-Z][a-z]{3,}$/.test(first)) add(first, r, label);
      }
    }
    const list = [...out.values()].sort((a, b) => b.key.length - a.key.length);
    cache = { at: Date.now(), people: list };
    return list;
  } finally {
    db.close();
  }
}

export function avatar(hash: string): Buffer | null {
  if (!/^[0-9a-f]{64}$/.test(hash) || !existsSync(LOG_DB)) return null;
  const db = new DatabaseSync(LOG_DB, { readOnly: true });
  try {
    const row = db.prepare("select bytes from blobs where hash = ? and kind = 'avatar' and codec = 'raw'").get(hash) as { bytes: Uint8Array } | undefined;
    return row?.bytes ? Buffer.from(row.bytes) : null;
  } finally {
    db.close();
  }
}

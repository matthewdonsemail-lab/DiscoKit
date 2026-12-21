// Who's who, the way log has it. A handle means nothing on its own: the same handle can be the
// player on one platform and someone else on another. So every person is an identity on a
// platform (log's identities), named the way log names it: the person log links it to, else
// that account's own display name, else the bare handle. The player's own accounts are the ones
// log says sent the player's messages (fromOwner); the handles in .env.local only count when
// log has none to go by (no local log.db).
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { LOG_DB } from '../constants/owner.ts';
import { OWNER_HANDLES, PLAYER } from '../config/player.ts';
import { rows } from '../utils/sqlite.ts';

interface Identity {
  platform: string;
  handle: string | null;
  displayName: string | null;
  personId: string | null;
  personName: string | null;
}

export interface Whois {
  // One of the player's own accounts on this platform?
  isOwner(platform: string, handle: string): boolean;
  // How to name this account in a prompt: the player's name, a linked person's name, the
  // account's display name with its handle, or the bare @handle.
  nameOf(platform: string, handle: string): string;
}

const key = (platform: string, handle: string) => `${platform.toLowerCase()}:${handle.toLowerCase()}`;
const TEN_MINUTES = 10 * 60_000;
let cached: { at: number; whois: Whois } | null = null;

function build(): Whois {
  const byKey = new Map<string, Identity>();
  const owner = new Set<string>();
  if (existsSync(LOG_DB)) {
    const db = new DatabaseSync(LOG_DB, { readOnly: true });
    try {
      for (const i of rows<Identity>(db.prepare('select i.platform, i.handle, i.displayName, i.personId, p.name personName from identities i left join persons p on p.personId = i.personId where i.handle is not null')))
        if (i.handle) byKey.set(key(i.platform, i.handle), i);
      for (const o of rows<{ platform: string; handle: string | null }>(db.prepare('select i.platform, i.handle from identities i join (select distinct senderPlatform p, senderUserId u from messages where fromOwner = 1) m on m.p = i.platform and m.u = i.userId')))
        if (o.handle) owner.add(key(o.platform, o.handle));
    } finally {
      db.close();
    }
  }
  // No log to go by: the handles from settings, on any platform.
  const anyPlatform = owner.size ? new Set<string>() : new Set(OWNER_HANDLES.map((h) => h.toLowerCase()));
  const isOwner = (platform: string, handle: string) => owner.has(key(platform, handle)) || anyPlatform.has(handle.toLowerCase()) || handle === 'You';
  return {
    isOwner,
    nameOf(platform, handle) {
      if (isOwner(platform, handle)) return PLAYER;
      const i = byKey.get(key(platform, handle));
      if (i?.personName) return i.personName;
      if (i?.displayName && i.displayName.toLowerCase() !== handle.toLowerCase()) return `${i.displayName} (@${handle})`;
      return `@${handle}`;
    },
  };
}

export function whois(): Whois {
  if (!cached || Date.now() - cached.at > TEN_MINUTES) cached = { at: Date.now(), whois: build() };
  return cached.whois;
}

export { PEOPLE_RULE } from '../prompt/people.ts';

// The people the player talks to, from log's database (~/.logCli/log.db), with their profile
// pictures: who can be named in a line or a plan, and the picture to show beside the name.
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PLAYER_ALIASES } from '../../../engine/config/index.ts';
import { whois } from '../../../engine/people/index.ts';

export const LOG_DB = resolve(homedir(), '.logCli/log.db');
// Names that are also ordinary words or are his own: never matched as a person.
const SKIP = new Set([...PLAYER_ALIASES, 'a', 'i', 'me', 'you', 'bot', 'vibe bot', 'admin', 'user', 'unknown', 'deleted user', 'the', 'and', 'man', 'bro', 'mate', 'king', 'god', 'boss', 'logic', 'drama', 'empathy', 'authority', 'volition', 'endurance', 'composure', 'perception', 'shivers', 'suggestion', 'rhetoric', 'encyclopedia', 'interfacing', 'savoir faire', 'hand/eye coordination', 'reaction speed', 'half light', 'inland empire', 'electrochemistry', 'conceptualization', 'visual calculus', 'esprit de corps', 'pain threshold', 'physical instrument']);
// Three-letter words that open a display name ("The Growth Guy") without being a first name.
const SHORT_WORDS = new Set('the and not but for you are was his her its our all any one two six ten new old big bad fat hot red top low mid real get got let set run out off now how who why yes may can has had did say see use app web dev bot pro vip ceo cto cfo gtm seo inc llc not own day way man boy guy god art air ice sun sea sky zen fun try buy sir her hey too via per'.split(' '));

export type Person = { key: string; exact: boolean; label: string; hash: string; platform: string; n: number };
let cache: { at: number; people: Person[] } | null = null;

export function people(): Person[] {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.people;
  if (!existsSync(LOG_DB)) return []; // hosted log: no local database to read people from
  const db = new DatabaseSync(LOG_DB, { readOnly: true });
  try {
    // Everyone with a picture who has written to him (or is a named person in log), busiest first.
    const rows = db.prepare(`
      select i.platform, i.userId, i.handle, i.displayName, i.personId, pr.name personName, p.avatarHash hash,
        (select count(*) from messages m where m.senderPlatform = i.platform and m.senderUserId = i.userId and m.fromOwner = 0) n,
        exists (select 1 from messages m join chats c on c.chatId = m.chatId where m.senderPlatform = i.platform and m.senderUserId = i.userId and m.fromOwner = 0 and c.kind = 'dm') dm
      from identities i join identityProfiles p using (platform, userId)
      left join persons pr on pr.personId = i.personId
      where p.avatarHash is not null`).all() as { platform: string; userId: string; handle: string | null; displayName: string | null; personId: string | null; personName: string | null; hash: string; n: number; dm: number }[];
    // Who's who as log has it (engine/people/whois.ts): a name points at one account, or at
    // several only when log links them as one person. A name shared by accounts log hasn't
    // linked (nightowl on Discord and nightowl on X) points at nobody, rather than a guess.
    const w = whois();
    const out = new Map<string, Person>();
    const owners = new Map<string, string>(); // name -> the account (or linked person) it points at
    const ambiguous = new Set<string>();
    const add = (name: string | null | undefined, r: (typeof rows)[number], label: string) => {
      const key = String(name ?? '').trim();
      if (key.length < 3 || SKIP.has(key.toLowerCase()) || taken.has(key.toLowerCase())) return;
      const who = r.personId ? `person:${r.personId}` : `${r.platform}:${r.userId}`;
      const k0 = key.toLowerCase();
      if (owners.has(k0) && owners.get(k0) !== who) ambiguous.add(k0);
      owners.set(k0, who);
      // A lower-case handle (coolcat, nightowl) is matched in any case; a name only capitalised
      // (Priya, Tin), so the word "tin" isn't Tin.
      const exact = key !== key.toLowerCase() || key.length < 5;
      const k = key.toLowerCase();
      const had = out.get(k);
      if (!had || had.n < r.n) out.set(k, { key, exact, label, hash: r.hash, platform: r.platform, n: r.n });
    };
    // The people he's talked with a fair bit, then anyone else who has messaged him directly,
    // who only takes a name nobody above has.
    const known = (r: (typeof rows)[number]) => r.n >= 5 || !!r.personId;
    let taken = new Set<string>();
    for (const r of [...rows.filter(known), null, ...rows.filter((x) => !known(x) && x.dm)]) {
      if (!r) {
        taken = new Set(owners.keys());
        continue;
      }
      if (r.handle && w.isOwner(r.platform, r.handle)) continue; // the player's own accounts, per platform
      const label = r.personName || r.displayName || r.handle || '';
      add(r.handle, r, label);
      add(r.displayName, r, label);
      add(r.personName, r, label);
      // First names too (Priya from "Priya Shah"), when it's a real word-like name.
      for (const full of [r.displayName, r.personName]) {
        const first = String(full ?? '').split(/\s+/)[0];
        if (first && first !== full && (/^[A-Z][a-z]{3,}$/.test(first) || (/^[A-Z][a-z]{2}$/.test(first) && !SHORT_WORDS.has(first.toLowerCase())))) add(first, r, label);
      }
    }
    const list = [...out.values()].filter((p) => !ambiguous.has(p.key.toLowerCase())).sort((a, b) => b.key.length - a.key.length);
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

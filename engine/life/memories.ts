// Your messages about what was just said, from log-cli's semantic search.
import { logSearch, toHit } from '../search/index.ts';
import { EXCLUDE } from '../constants/patterns.ts';
import { whois } from '../people/whois.ts';
import { localStamp } from '../prompt/now.ts';
import type { LogSearchResult } from '../search/index.ts';

export async function memoriesFor(text: string | null): Promise<string[]> {
  if (!text || EXCLUDE.test(text)) return [];
  const found = await logSearch(text, 24).catch((): LogSearchResult => ({ hits: [] }));
  return found.hits
    .map(toHit)
    .filter((h) => !h.lines.some((l) => EXCLUDE.test(l.text)))
    .map((h) => `${localStamp(h.at)} ${h.platform}${h.with?.length ? ` with ${h.with.slice(0, 3).map((x) => whois().nameOf(h.platform, x.replace(/^@/, ''))).join(', ')}` : ''}: ${h.lines.map((l) => `${l.who ? whois().nameOf(h.platform, l.who) : ''}: ${l.text}`).join(' / ')}`);
}

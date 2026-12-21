// Bridges the game to log's semantic search: the CLI over ~/.logCli/log.db when log is
// installed here, otherwise hosted log, signed in (logAccess/).
import { execFile } from 'node:child_process';
import { LOG_CLI } from '../logAccess/constants.ts';
import { hasLocalLog, logRepo } from '../logAccess/status.ts';
import { hostedSearch } from '../logAccess/hosted.ts';
import type { Hit, LogSearchResult, SearchableSkill } from './types.ts';

export type * from './types.ts';

const cache = new Map<string, Promise<LogSearchResult>>();

export function logSearch(query: string, limit: number): Promise<LogSearchResult> {
  const key = `${limit}\u0000${query}`;
  let run = cache.get(key);
  if (!run) {
    run = hasLocalLog() ? localSearch(query, limit) : hostedSearch(logRepo(), query, limit);
    cache.set(key, run);
    run.catch(() => cache.delete(key));
  }
  return run;
}

// The installed CLI. No shell: the query goes through as one argument, never parsed as a command.
function localSearch(query: string, limit: number): Promise<LogSearchResult> {
  return new Promise<LogSearchResult>((ok, fail) => {
    execFile(LOG_CLI, ['search', query, '--limit', String(limit), '--json'], { maxBuffer: 32 << 20, windowsHide: true }, (err, stdout) => {
      if (err) return fail(err);
      try {
        ok(JSON.parse(stdout) as LogSearchResult);
      } catch (e) {
        fail(e);
      }
    });
  });
}

// Trim log-cli's hit down to what the page shows.
export const toHit = (h: LogSearchResult['hits'][number]): Hit => ({
  score: h.score,
  at: h.chunk.at,
  platform: h.chunk.platform,
  with: h.chunk.with,
  place: h.chunk.place?.kind,
  lines: h.chunk.text
    .split('\n')
    .filter((l) => !/^\(\d+ more line/.test(l))
    .map((l) => {
      const m = l.match(/^@([^:]+):\s?(.*)$/);
      return m ? { who: m[1], text: m[2] } : { who: '', text: l };
    }),
});

// A skill is bound to log.db by searching with its own words from the wiki:
// its tagline and who it's "cool for". The long description pulls the search
// towards its darkest phrases (Volition's "iron barrel which promises
// oblivion"), so it is shown on the page but not used to search.
export function skillQuery(skill: SearchableSkill): string {
  const coolFor = skill.coolFor
    .split(',')
    .map((s) => s.trim())
    .filter((s) => !/suicid/i.test(s))
    .join(', ');
  return [skill.tagline, coolFor].filter(Boolean).join(' ');
}

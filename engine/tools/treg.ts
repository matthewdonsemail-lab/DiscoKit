// The live web and paid APIs, all through the treg CLI: web_search (crawl4ai.web.search,
// $0.00089 a search), web_read (crawl4ai.web.scrape, a page as text, $0.00038 a page), and
// the catalog itself: treg_search, treg_get (one endpoint) and treg_call.
import { execFile } from 'node:child_process';
import { TREG } from './constants.ts';
import { clip } from './clip.ts';
import type { TregCallArgs, TregGetArgs, TregSearchArgs, WebReadArgs, WebSearchArgs } from './types.ts';

// One search result as treg returns it (nothing checks it; each field goes into text).
interface SearchRow {
  title?: unknown;
  url?: unknown;
  snippet?: unknown;
}

// A scraped page as treg returns it.
interface ScrapedPage {
  markdown?: unknown;
  reason?: unknown;
}

export function web_search({ query }: WebSearchArgs): Promise<string> {
  return new Promise((ok) => {
    const q = String(query ?? '').slice(0, 500);
    if (!q.trim()) return ok('Give a query.');
    execFile(TREG, ['call', 'crawl4ai.web.search', '--query', `q=${q}`], { timeout: 30_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      let rows: unknown = null;
      try { rows = (JSON.parse(stdout) as Record<string, unknown>).rows; } catch {}
      if (!rows || !Array.isArray(rows)) return ok(`Search failed: ${err?.message ?? 'no results came back'}`);
      const list: SearchRow[] = rows;
      if (!list.length) return ok('No results.');
      ok(clip(list.slice(0, 10).map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${String(r.snippet ?? '').replace(/\s+/g, ' ')}`).join('\n')));
    });
  });
}

export function web_read({ url }: WebReadArgs): Promise<string> {
  return new Promise((ok) => {
    const u = String(url ?? '').trim();
    if (!/^https?:\/\//i.test(u)) return ok('Give a full http(s) URL.');
    execFile(TREG, ['call', 'crawl4ai.web.scrape', '--method', 'POST', '--data', JSON.stringify({ url: u, format: 'md', timeout: 25 })], { timeout: 40_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      let data: ScrapedPage | null | undefined = null;
      try { data = (JSON.parse(stdout) as Record<string, ScrapedPage | null | undefined>).data; } catch {}
      if (!data?.markdown) return ok(`Could not read it: ${data?.reason ?? err?.message ?? 'no text came back'}`);
      ok(clip(String(data.markdown)));
    });
  });
}

// treg: the catalog, one endpoint, and a call. stderr carries what treg charged.
const treg = (args: string[], timeout = 60_000): Promise<string> =>
  new Promise((ok) => {
    execFile(TREG, args, { timeout, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      const charged = /charged \$[\d.]+/.exec(stderr ?? '')?.[0];
      const failed = err && !String(stdout ?? '').trim() ? `Failed: ${String(stderr || err.message).split('\n').filter((l) => !/^treg: (after|treg\.)/.test(l)).join(' ').slice(0, 400)}` : '';
      ok(clip(`${charged ? `(${charged})\n` : ''}${failed || String(stdout ?? '').trim() || '(no output)'}`));
    });
  });

export const treg_search = ({ query }: TregSearchArgs): Promise<string> => treg(['catalog', 'search', String(query ?? '')], 30_000);
export const treg_get = ({ id }: TregGetArgs): Promise<string> => treg(['catalog', 'get', String(id ?? '')], 30_000);
export const treg_call = ({ id, query = {}, method, body }: TregCallArgs): Promise<string> => {
  const args = ['call', String(id ?? '')];
  for (const [k, v] of Object.entries(query ?? {})) args.push('--query', `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`);
  if (body && Object.keys(body).length) args.push('--method', String(method ?? 'POST').toUpperCase(), '--data', JSON.stringify(body));
  else if (method) args.push('--method', String(method).toUpperCase());
  return treg(args, 120_000);
};

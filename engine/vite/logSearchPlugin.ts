// The Vite dev server's search routes, over log-cli's semantic search (search/).
//   GET /api/search?q=...&limit=8   -> hits for any query
//   GET /api/skill/:id?limit=8      -> the messages bound to one skill
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { logSearch, skillQuery, toHit } from '../search/index.ts';
import type { Skill } from '../types/index.ts';
import { errorText, sendJson } from './http.ts';

export function logSearchPlugin(skillsDir: string): Plugin {
  const skills = () => JSON.parse(readFileSync(resolve(skillsDir, 'index.json'), 'utf8')) as Skill[];
  return {
    name: 'log-search',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://local');
        const limit = Math.min(Number(url.searchParams.get('limit')) || 8, 25);
        try {
          if (url.pathname === '/api/search') {
            const q = (url.searchParams.get('q') ?? '').trim();
            if (!q) return sendJson(res, 400, { error: 'q is required' });
            const r = await logSearch(q, limit);
            return sendJson(res, 200, { query: q, ms: r.ms, hits: r.hits.map(toHit) });
          }
          const m = url.pathname.match(/^\/api\/skill\/([a-z]+)$/);
          if (m) {
            const skill = skills().find((s) => s.id === m[1]);
            if (!skill) return sendJson(res, 404, { error: `no skill ${m[1]}` });
            const query = skillQuery(skill);
            const r = await logSearch(query, limit);
            return sendJson(res, 200, { skill, query, ms: r.ms, hits: r.hits.map(toHit) });
          }
        } catch (e) {
          return sendJson(res, 500, { error: errorText(e) });
        }
        next();
      });
    },
  };
}

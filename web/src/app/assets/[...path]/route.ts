// The game's files where they already live, nothing copied: skill portraits, images,
// game data (thoughts) and your own sound effects (kept out of git).
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { repo } from '~/server/game';

const ROOTS: Record<string, string> = {
  skills: resolve(repo, 'discoelysiumgame/skills'),
  images: resolve(repo, 'discoelysiumgame/images'),
  data: resolve(repo, 'discoelysiumgame/data'),
  sfx: resolve(repo, 'sfx/Sound Effects'),
  editor: resolve(repo, 'skill-editor/src/content'), // the skill editor's images and fonts
};
const TYPES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};

export async function GET(_request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const [area, ...rest] = (await ctx.params).path;
  const base = ROOTS[area];
  if (!base || !rest.length) return new Response('Not found', { status: 404 });
  const file = resolve(base, ...rest.map(decodeURIComponent));
  if (!file.startsWith(base + sep)) return new Response('Not found', { status: 404 });
  try {
    if (!(await stat(file)).isFile()) throw new Error();
  } catch {
    return new Response('Not found', { status: 404 });
  }
  return new Response(new Uint8Array(await readFile(file)), {
    headers: { 'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'max-age=3600' },
  });
}

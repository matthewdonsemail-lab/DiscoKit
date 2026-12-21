// A skill's spoken line (lifeVoice.js), kept on disk and served as it is.
import { readFile } from 'node:fs/promises';
import { game } from '~/server/game';

export async function GET(_request: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const path = game.voiceFile(file);
  if (!path) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(await readFile(path)), {
    headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'max-age=31536000, immutable' },
  });
}

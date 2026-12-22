// A skill's spoken line (lifeVoice.js), kept on disk and served as it is. ?live: if it's still
// being spoken, its sound as it's made (engine/voice/live.ts).
import { readFile } from 'node:fs/promises';
import { LIVE_TYPE } from '../../../../../../engine/voice/live.ts';
import { game } from '~/server/game';

export async function GET(request: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const now = new URL(request.url).searchParams.has('live') ? game.voiceLive(file) : null;
  if (now) return new Response(now, { headers: { 'Content-Type': LIVE_TYPE, 'Cache-Control': 'no-store, no-transform' } });
  const path = await game.voiceFile(file);
  if (!path) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(await readFile(path)), {
    headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'max-age=31536000, immutable' },
  });
}

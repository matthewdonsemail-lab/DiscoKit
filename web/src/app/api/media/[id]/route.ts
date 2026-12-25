// A small likeness of a picture, video or sound a tool came across (server/media.ts), by the id
// the turn gave it. In parts when asked: an iPhone won't play a video any other way.
import { readFile } from 'node:fs/promises';
import { likeness } from '~/server/media';

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const got = await likeness((await ctx.params).id).catch(() => null);
  if (!got) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const bytes = new Uint8Array(await readFile(got.file));
  const headers = { 'Content-Type': got.type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=60' };
  const part = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!part) return new Response(bytes, { headers });
  const from = Number(part[1]), to = Math.min(part[2] ? Number(part[2]) : Infinity, bytes.length - 1);
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.length}` } });
  return new Response(bytes.slice(from, to + 1), { status: 206, headers: { ...headers, 'Content-Range': `bytes ${from}-${to}/${bytes.length}` } });
}

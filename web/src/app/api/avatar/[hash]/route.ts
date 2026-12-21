import { avatar } from '~/server/people';

// A profile picture out of log's database, by its hash.
export async function GET(_: Request, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const bytes = avatar(hash);
  if (!bytes) return new Response('not found', { status: 404 });
  const type = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0xff ? 'image/jpeg' : bytes.slice(0, 4).toString() === 'RIFF' ? 'image/webp' : bytes.slice(0, 3).toString() === 'GIF' ? 'image/gif' : 'application/octet-stream';
  return new Response(new Uint8Array(bytes), { headers: { 'content-type': type, 'cache-control': 'public, max-age=604800, immutable' } });
}

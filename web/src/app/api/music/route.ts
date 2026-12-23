// Your music: whatever's in data/music (and folders inside it). On its own, the songs, what each says
// about itself (server/musicTags.ts) and the folders; ?file=<one of them>, that song, a piece at a time
// as the browser asks for it; ?cover=<one of them>, the picture inside it.
import { createReadStream } from 'node:fs';
import { mkdir, readdir, stat } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { repo } from '~/server/game';
import { coverOf, tagsIn } from '~/server/musicTags';

const FOLDER = resolve(repo, 'data/music');
const TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.webm': 'audio/webm',
};
// The most sent at once. A browser keeps six connections to a site, and one sent a whole song
// holds its own until it's played: a few tabs, and the menus had none left to load with.
const PIECE = 1 << 20;
const COPYING = 3000; // changed this recently (ms): still being downloaded, left for the next look

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

async function look() {
  await mkdir(FOLDER, { recursive: true });
  const all = (await readdir(FOLDER, { recursive: true, withFileTypes: true })).map((d) => ({ dir: d.isDirectory(), path: relative(FOLDER, join(d.parentPath, d.name)).replaceAll('\\', '/') }));
  const folders = all.filter((x) => x.dir).map((x) => x.path).sort(byName);
  const files = all.filter((x) => !x.dir).map((x) => x.path).filter((f) => TYPES[extname(f).toLowerCase()]);
  const ready = await Promise.all(files.map((f) => stat(join(FOLDER, f)).then((s) => s.isFile() && s.size > 0 && Date.now() - s.mtimeMs > COPYING, () => false)));
  return { songs: files.filter((_, i) => ready[i]).sort(byName), folders };
}

export async function GET(request: Request) {
  const asks = new URL(request.url).searchParams;
  const [file, cover] = [asks.get('file'), asks.get('cover')];
  const all = await look();
  if (cover !== null) {
    const picture = all.songs.includes(cover) ? await coverOf(join(FOLDER, cover)) : null;
    if (!picture) return new Response('Not found', { status: 404 });
    return new Response(picture.data, { headers: { 'Content-Type': picture.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' } }); // its address changes when the file does
  }
  if (file === null) return Response.json({ ...all, tags: await tagsIn(FOLDER, all.songs) }, { headers: { 'Cache-Control': 'no-store' } });
  if (!all.songs.includes(file)) return new Response('Not found', { status: 404 }); // only what's listed: never a path out of the folder
  const path = join(FOLDER, file);
  const { size } = await stat(path);
  const headers: Record<string, string> = { 'Content-Type': TYPES[extname(file).toLowerCase()], 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const asked = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  let [start, end] = [0, size - 1];
  const part = !!asked && !!(asked[1] || asked[2]);
  if (part) {
    if (asked[1]) [start, end] = [Number(asked[1]), asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1];
    else start = Math.max(0, size - Number(asked[2]));
    if (asked[1]) end = Math.min(end, start + PIECE - 1);
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length'] = String(end - start + 1);
  const body = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream<Uint8Array>;
  return new Response(body, { status: part ? 206 : 200, headers });
}

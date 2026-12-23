// What a song says about itself: the title, artist, album, length and cover saved inside the file. Read once,
// and again only if the file changes.
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parseFile, selectCover } from 'music-metadata';

export type Tags = { title: string; artist: string; album: string; seconds: number; cover: number }; // cover: when the file last changed, or 0 without one

const NONE: Tags = { title: '', artist: '', album: '', seconds: 0, cover: 0 };
const AT_ONCE = 8;
const known = new Map<string, { changed: number; tags: Promise<Tags> }>();

async function read(path: string, changed: number): Promise<Tags> {
  const { common, format } = await parseFile(path, { duration: false, skipPostHeaders: true });
  return { title: common.title?.trim() ?? '', artist: common.artist?.trim() ?? '', album: common.album?.trim() ?? '', seconds: Math.round(format.duration ?? 0), cover: selectCover(common.picture) ? Math.round(changed) : 0 };
}

async function tagsOf(path: string): Promise<Tags> {
  const changed = await stat(path).then((s) => s.mtimeMs, () => 0);
  const was = known.get(path);
  if (was?.changed === changed) return was.tags;
  const tags = read(path, changed).catch(() => NONE); // no tags, or none we can read: its name does
  known.set(path, { changed, tags });
  return tags;
}

export async function tagsIn(folder: string, songs: string[]): Promise<Record<string, Tags>> {
  const out: Record<string, Tags> = {};
  for (let i = 0; i < songs.length; i += AT_ONCE) await Promise.all(songs.slice(i, i + AT_ONCE).map(async (f) => { out[f] = await tagsOf(join(folder, f)); }));
  return out;
}

export async function coverOf(path: string): Promise<{ data: Uint8Array<ArrayBuffer>; type: string } | null> {
  const found = await parseFile(path, { duration: false, skipPostHeaders: true }).then((m) => selectCover(m.common.picture), () => null);
  return found && /^image\/(?:jpe?g|png|webp|gif|avif)$/.test(found.format) ? { data: new Uint8Array(found.data), type: found.format } : null;
}

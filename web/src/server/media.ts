// The pictures, videos and sounds the tools come across, for the painting and the steps
// (lib/mediaPaths.ts finds their names). The page only ever gets a small likeness: a few silent
// seconds of a video, a picture made smaller, a sound's shape. And only of a file that a tool
// call named here: it asks by id, never by path.
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from 'node:fs';
import { homedir, setPriority, tmpdir } from 'node:os';
import { basename, resolve } from 'node:path';
import { createSerialQueue, type Queue } from '../../../engine/voice/queue.ts';
import { candidates, kindOf, type Media } from '../lib/mediaPaths.ts';

type Known = { path: string; kind: Media['kind'] };
const g = globalThis as unknown as { mediaSeen?: Map<string, Known>; mediaSalt?: string; mediaQueue?: Queue };
const seen = (g.mediaSeen ??= new Map());
const salt = (g.mediaSalt ??= randomBytes(16).toString('hex'));
const inTurn = (g.mediaQueue ??= createSerialQueue()); // one made at a time: the voices need the computer too

const START = resolve(homedir(), '.buzz/REPOS'); // where the tools start (engine/tools/scope.ts)
const MOST = 6; // shown of one call
const NAMES = 60; // looked for on the disk, at most
const KNOWN = 500;

// What one call came across, what it made first. since: when it began.
export function mediaOf(name: string, args: Record<string, unknown>, result: string, since: number): Media[] {
  const { about: _said, content: _c, old_text: _o, new_text: _n, ...rest } = args ?? {};
  const run = name === 'bash' ? String(rest.command ?? '') : Object.values(rest).map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join('\n');
  const found: (Media & { at: number })[] = [];
  for (const { places, asked } of candidates(run, result, START, homedir()).slice(0, NAMES)) {
    for (const path of places.slice(0, 6)) {
      const kind = kindOf(path);
      let s;
      try { s = statSync(path); } catch { continue; }
      if (!kind || !s.isFile() || s.size < 512) continue;
      const id = createHash('sha256').update(`${salt}|${path}`).digest('hex').slice(0, 24);
      if (!found.some((f) => f.id === id)) found.push({ id, kind, name: basename(path), made: asked || s.mtimeMs >= since - 1000, at: s.mtimeMs });
      seen.delete(id);
      seen.set(id, { path, kind });
      break;
    }
  }
  while (seen.size > KNOWN) seen.delete(seen.keys().next().value!);
  return found.sort((a, b) => Number(b.made) - Number(a.made) || (a.made ? b.at - a.at : 0)).slice(0, MOST).map(({ at: _at, ...m }) => m);
}

// ---- the likenesses ----
const DIR = resolve(tmpdir(), 'discokit-media');
const KEEP = 60; // files: the ones looked at longest ago go
const even = (w: number) => `scale=w='trunc(min(${w},iw)/2)*2':h=-2`;

const run = (cmd: string, args: string[], timeout: number): Promise<string> => new Promise((ok, no) => {
  const p = execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 1024 * 1024 }, (e, out) => (e ? no(e) : ok(out)));
  try { if (p.pid) setPriority(p.pid, 10); } catch {} // behind everything else
});

async function make({ path, kind }: Known, out: string): Promise<void> {
  const ff = (...args: string[]) => run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-threads', '2', '-protocol_whitelist', 'file', ...args, out], 45_000);
  if (kind === 'image') return void (await ff('-i', path, '-frames:v', '1', '-vf', even(1080), '-q:v', '4'));
  if (kind === 'sound') return void (await ff('-t', '90', '-i', path, '-filter_complex', 'showwavespic=s=1200x420:split_channels=0:scale=sqrt:colors=white', '-frames:v', '1'));
  // Not its first moment, which is so often black.
  const long = Number(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], 10_000).catch(() => '')) || 0;
  await ff('-ss', String(long > 8 ? Math.min(long * 0.15, 30) : 0), '-t', '6', '-i', path, '-an', '-vf', `${even(540)},fps=15`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '29', '-pix_fmt', 'yuv420p', '-movflags', '+faststart');
}

// The file to show for it, made the first time it's asked for; null if there's none to be had
// (it's gone, or still being written).
export async function likeness(id: string): Promise<{ file: string; type: string } | null> {
  const known = seen.get(id);
  if (!known) return null;
  let s;
  try { s = statSync(known.path); } catch { return null; }
  const [ext, type] = known.kind === 'video' ? ['mp4', 'video/mp4'] : known.kind === 'image' ? ['jpg', 'image/jpeg'] : ['png', 'image/png'];
  const file = resolve(DIR, `${createHash('sha256').update(`${known.path}|${s.mtimeMs}|${s.size}`).digest('hex').slice(0, 24)}.${ext}`);
  return inTurn(async () => {
    if (!existsSync(file)) {
      mkdirSync(DIR, { recursive: true });
      const part = file.replace(/\.(\w+)$/, '.part.$1');
      try {
        await make(known, part);
        renameSync(part, file);
      } catch {
        rmSync(part, { force: true });
        return null;
      }
      const all = readdirSync(DIR).map((f) => ({ f, at: statSync(resolve(DIR, f)).mtimeMs })).sort((a, b) => b.at - a.at);
      for (const { f } of all.slice(KEEP)) rmSync(resolve(DIR, f), { force: true });
    } else utimesSync(file, new Date(), new Date());
    return { file, type };
  });
}

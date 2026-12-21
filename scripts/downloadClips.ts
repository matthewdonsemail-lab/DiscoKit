// Downloads every recorded clip of the 24 skills and the voiced thoughts from Scribe's audio
// host into data/voice/clips/ (.ogg, plus the 24 kHz mono .wav the voice cloning uses).
// Clips already there are skipped. Free files; run it again any time.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite';
import type { ExecFileOptions } from 'node:child_process';
import type { Skill, Thought } from '../engine/index.ts';

const runFile = promisify(execFile);
const run = (cmd: string, args: string[], opts: ExecFileOptions = {}) => runFile(cmd, args, { windowsHide: true, ...opts });
const repo = resolve(import.meta.dirname, '..');
const HOST = 'https://pub-1f011893bdfa4928bd54db77ca23344e.r2.dev';
const dir = resolve(repo, 'data/voice/clips');
mkdirSync(dir, { recursive: true });

const map: Record<string, string> = JSON.parse(readFileSync(resolve(repo, 'data/scribe/audio_map.json'), 'utf8'));
const skills = JSON.parse(readFileSync(resolve(repo, 'discoelysiumgame/skills/index.json'), 'utf8')).map((s: Skill) => s.name);
const db = new DatabaseSync(resolve(repo, 'data/disco-api/disco.db'), { readOnly: true });
// sqlite rows come back as loose records; read the columns we use.
const text = (v: SQLOutputValue | undefined): string | null => (typeof v === 'string' ? v : null);
const actors = db.prepare('select id, name from actors').all().map((r) => ({ id: r.id, name: text(r.name) ?? '' }));
// Clips matched the way the game matches them: by the line's text (lifeVoice's clipFor),
// which finds far more than the entry ids alone.
const { createLifeVoice } = await import('../engine/index.ts');
const voice = createLifeVoice(repo);
const want = new Map<string, string>(); // clip -> who
for (const s of skills) {
  const ids = actors.filter((a) => a.name === s || a.name.startsWith(`${s} (`)).map((a) => a.id);
  for (const r of db.prepare(`select conversationid c, id, dialoguetext t from dentries where actor in (${ids.join(',') || -1})`).all()) {
    const t = text(r.t);
    const clip = map[`${r.c}:${r.id}`] ?? (t ? voice.clipFor(t, s) : null);
    if (clip) want.set(clip, s);
  }
}
const thoughts: Thought[] = JSON.parse(readFileSync(resolve(repo, 'discoelysiumgame/data/thoughts.json'), 'utf8'));
for (const t of thoughts) for (const l of t.lines ?? []) if (l.clip) want.set(l.clip, `thought:${t.id}`);

const todo = [...want.keys()].filter((c) => !existsSync(resolve(dir, c.replace(/\.ogg$/, '.wav'))));
console.log(`[clips] ${want.size} clips for 24 skills and ${thoughts.filter((t) => (t.lines ?? []).some((l) => l.clip)).length} thoughts; ${want.size - todo.length} already here, ${todo.length} to fetch`);
let done = 0, failed = 0, bytes = 0;
const started = Date.now();
async function one(clip: string): Promise<void> {
  const ogg = resolve(dir, clip);
  const wav = ogg.replace(/\.ogg$/, '.wav');
  try {
    if (!existsSync(ogg)) {
      const res = await fetch(`${HOST}/${clip.startsWith('npc_') ? 'npc_audio' : 'audio'}/${clip}`);
      if (!res.ok) throw new Error(String(res.status));
      const buf = Buffer.from(await res.arrayBuffer());
      bytes += buf.length;
      writeFileSync(ogg, buf);
    }
    await run('ffmpeg', ['-v', 'error', '-y', '-i', ogg, '-ac', '1', '-ar', '24000', wav]);
  } catch (e) {
    failed++;
  }
  if (++done % 250 === 0 || done === todo.length) console.log(`[clips] ${done}/${todo.length} (${failed} failed, ${(bytes / 1e6).toFixed(0)} MB, ${Math.round((Date.now() - started) / 1000)} s)`);
}
const queue = [...todo];
await Promise.all(Array.from({ length: 12 }, async () => { while (queue.length) await one(queue.shift()!); }));
console.log(`[clips] done: ${todo.length - failed} fetched, ${failed} failed`);

// The game's recorded lines. disco-elysium-scribe's data/scribe/audio_map.json maps
// "conversation:entry" to a clip file and data/scribe/search_index.json gives every line's
// text, so a disco.db line finds its clip by its text. Clips are fetched from the clip host
// and kept as 24 kHz mono WAV under data/voice/clips/, and gathered into clone samples.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CLIP_HOST, MAX_REFS, REF_SECONDS } from './constants.ts';
import { asRecord, messageOf, norm, prop, readJsonFile, run } from './helpers.ts';
import type { ClipWav, SampleLimits, Sample, Samples, VoiceLog, VoicePaths, VoiceRef } from './types.ts';

export type Clips = {
  clipFor(text: unknown, who?: string | null): string | null;
  clipWav(name: string): Promise<ClipWav>;
  samplesOf(skill: string, refs: VoiceRef[], limits?: SampleLimits): Promise<Samples>;
};

export function createClips(repo: string, paths: VoicePaths, log: VoiceLog): Clips {
  const { clipsDir } = paths;

  let clipOf: Map<string, string> | null = null; // normalised line text -> clip file name
  function clipIndex(): Map<string, string> {
    if (clipOf) return clipOf;
    clipOf = new Map();
    const mapFile = resolve(repo, 'data/scribe/audio_map.json');
    const indexFile = resolve(repo, 'data/scribe/search_index.json');
    if (!existsSync(mapFile) || !existsSync(indexFile)) {
      log('no data/scribe/audio_map.json or search_index.json: lines stay silent');
      return clipOf;
    }
    const map = asRecord(readJsonFile(mapFile));
    const actorsFile = resolve(repo, 'data/scribe/actors.json');
    const actorName: Record<string, unknown> = existsSync(actorsFile) ? Object.fromEntries(Object.entries(asRecord(readJsonFile(actorsFile))).map(([id, a]) => [id, prop(a, 'name')])) : {};
    const rows = readJsonFile(indexFile);
    for (const row of Array.isArray(rows) ? rows : []) {
      const [conv, entry, actor, text]: unknown[] = Array.isArray(row) ? row : [];
      const clip = map[`${conv}:${entry}`];
      if (typeof clip !== 'string' || !clip || !text) continue;
      // Keyed by the words and who says them: the same words from another character are another recording.
      const who = String(actorName[String(actor)] ?? '').replace(/^Perception \(.*\)$/, 'Perception');
      if (!clipOf.has(`${who}|${norm(text)}`)) clipOf.set(`${who}|${norm(text)}`, clip);
      if (!clipOf.has(norm(text))) clipOf.set(norm(text), clip);
    }
    console.log(`[voice] ${clipOf.size.toLocaleString()} game lines with a recorded clip`);
    return clipOf;
  }

  // The clip for a line of the game, by its text as disco.db has it.
  const clipFor = (text: unknown, who?: string | null): string | null => (who ? clipIndex().get(`${who}|${norm(text)}`) : null) ?? clipIndex().get(norm(text)) ?? null;

  // A clip as 24 kHz mono WAV, fetched and converted once.
  async function clipWav(name: string): Promise<ClipWav> {
    const wav = resolve(clipsDir, name.replace(/\.ogg$/, '.wav'));
    if (!existsSync(wav)) {
      const ogg = resolve(clipsDir, name);
      if (!existsSync(ogg)) {
        const res = await fetch(`${CLIP_HOST}/${name.startsWith('npc_') ? 'npc_audio' : 'audio'}/${name}`);
        if (!res.ok) throw new Error(`clip ${name}: ${res.status}`);
        writeFileSync(ogg, Buffer.from(await res.arrayBuffer()));
      }
      await run('ffmpeg', ['-v', 'error', '-y', '-i', ogg, '-ac', '1', '-ar', '24000', wav]);
    }
    const bytes = readFileSync(wav);
    return { bytes, seconds: (bytes.length - 44) / (24000 * 2) };
  }

  // The clips worth cloning from: the closest first, 8 to 28 s of them.
  // limits: how much audio to gather. Inworld takes 8 to 28 s; Pocket uses up to about 30 s.
  async function samplesOf(skill: string, refs: VoiceRef[], limits: SampleLimits = { least: REF_SECONDS.least, most: REF_SECONDS.most, clips: MAX_REFS }): Promise<Samples> {
    const samples: Sample[] = [];
    let seconds = 0;
    for (const r of refs) {
      if (samples.length >= limits.clips || seconds >= limits.least) break;
      const w = await clipWav(r.clip).catch((e: unknown) => (log(messageOf(e)), null));
      if (!w || seconds + w.seconds > limits.most) continue;
      samples.push({ clip: r.clip, text: r.text, bytes: w.bytes });
      seconds += w.seconds;
    }
    if (!samples.length || seconds < 3) throw new Error(`not enough clip audio for ${skill} (${seconds.toFixed(1)} s)`);
    return { samples, seconds };
  }

  return { clipFor, clipWav, samplesOf };
}

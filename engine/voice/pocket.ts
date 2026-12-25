// Kyutai Pocket TTS: local, on the CPU, no credits. A line is spoken in the skill's cloned
// voice (pocketClone.ts) or its built-in one, one line at a time in the order asked for (the
// first line of a turn is ready first, and the rest are made while it plays), then mastered
// to MP3 under data/voice/lines/. How long each line took is kept for the trace.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sha1 } from '../utils/hash.ts';
import { FX_VERSION } from './constants.ts';
import { builtInFor, lineUrl, messageOf } from './helpers.ts';
import type { LiveLines } from './live.ts';
import type { Mastering } from './mastering.ts';
import type { PocketClone } from './pocketClone.ts';
import { Final, type ModelServer } from '../modelServer/index.ts';
import { createSerialQueue } from './queue.ts';
import type { LineTimes, VoiceLog, VoicePaths, VoiceRef } from './types.ts';

export type Pocket = {
  speak(skill: string, text: string, refs: VoiceRef[], thought?: boolean, started?: (url: string) => void, wanted?: () => boolean): Promise<string>;
  timesOf(url: string): LineTimes | null;
};

export function createPocket(paths: VoicePaths, server: ModelServer, clone: PocketClone, mastering: Mastering, live: LiveLines, log: VoiceLog): Pocket {
  const { linesDir } = paths;
  // One line at a time, in the order they were asked for (all at once, they'd slow each other down).
  const inOrder = createSerialQueue();
  const times = new Map<string, LineTimes>(); // url -> how long it waited, was spoken, was converted (ms)

  async function speak(skill: string, text: string, refs: VoiceRef[], thought = false, started?: (url: string) => void, wanted: () => boolean = () => true): Promise<string> {
    const asked = Date.now();
    const said = text.replace(/\[[^\]]*\]/g, ' ').replace(/\*/g, '').replace(/\s+/g, ' ').trim(); // directions aren't read out
    const cloned = await clone.clonedVoice(skill, refs).catch((e: unknown) => (log(`pocket: ${skill}: ${messageOf(e)}`), null));
    const voice = cloned ?? builtInFor(skill);
    const file = `${sha1(`pocket|${FX_VERSION}${thought ? '-thought' : ''}|${cloned ? `clone:${skill}` : voice}|${said}`)}.mp3`;
    const out = resolve(linesDir, file);
    if (existsSync(out)) return lineUrl(file);
    const form = new FormData();
    form.set('text', said);
    if (cloned) form.set('voice_wav', new Blob([readFileSync(cloned)]), 'voice.safetensors');
    else form.set('voice_url', voice);
    return inOrder(async () => {
      if (!wanted()) throw new Error('not said after all'); // he cut in while it waited its turn
      const turnCame = Date.now();
      await server.up(); // asleep or still loading: timed on its own
      const began = Date.now();
      const lineAt = lineUrl(file);
      const hearing = live.begin(file);
      let first = 0;
      let spoken = 0;
      try {
        let again = false;
        await server.ask('/tts', { method: 'POST', body: form }, async (res) => {
          if (!res.ok) throw new Final(`Pocket TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);
          // Broken off after some of it was heard: made again for the file, but what's playing ends there.
          if (first) { again = true; hearing.end(); }
          let broke = false; // the server went away part way: worth asking again
          const wav = async function* () {
            const from = res.body!.getReader();
            for (;;) {
              const { value, done } = await from.read().catch((e: unknown) => { broke = true; throw e; });
              if (done) break;
              yield value;
            }
            spoken = Date.now();
          };
          await mastering.master(wav(), out, thought, (pcm) => {
            if (again) return;
            hearing.add(pcm);
            if (!first) { first = Date.now(); started?.(lineAt); }
          }).catch((e: unknown) => { throw broke ? e : new Final(messageOf(e)); });
        });
      } finally {
        hearing.end();
      }
      times.set(lineAt, { waited: turnCame - asked, load: began - turnCame, first: first - began, speak: spoken - began, convert: Date.now() - spoken });
      return lineAt;
    });
  }

  return { speak, timesOf: (u) => times.get(u) ?? null };
}

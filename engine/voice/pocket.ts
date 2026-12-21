// Kyutai Pocket TTS: local, on the CPU, no credits. A line is spoken in the skill's cloned
// voice (pocketClone.ts) or its built-in one, one line at a time in the order asked for (the
// first line of a turn is ready first, and the rest are made while it plays), then mastered
// to MP3 under data/voice/lines/. How long each line took is kept for the trace.
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sha1 } from '../utils/hash.ts';
import { FX_VERSION } from './constants.ts';
import { builtInFor, lineUrl, messageOf } from './helpers.ts';
import type { Mastering } from './mastering.ts';
import type { PocketClone } from './pocketClone.ts';
import type { PocketServer } from './pocketServer.ts';
import { createSerialQueue } from './queue.ts';
import type { LineTimes, VoiceLog, VoicePaths, VoiceRef } from './types.ts';

export type Pocket = {
  speak(skill: string, text: string, refs: VoiceRef[], thought?: boolean): Promise<string>;
  timesOf(url: string): LineTimes | null;
};

export function createPocket(url: string, paths: VoicePaths, server: PocketServer, clone: PocketClone, mastering: Mastering, log: VoiceLog): Pocket {
  const { linesDir } = paths;
  // One line at a time, in the order they were asked for (all at once, they'd slow each other down).
  const inOrder = createSerialQueue();
  const times = new Map<string, LineTimes>(); // url -> how long it waited, was spoken, was converted (ms)

  async function speak(skill: string, text: string, refs: VoiceRef[], thought = false): Promise<string> {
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
      const began = Date.now();
      await server.up();
      const res = await fetch(`${url}/tts`, { method: 'POST', body: form }).catch((e: unknown) => {
        throw new Error(`Pocket TTS isn't running at ${url} (${messageOf(e)})`);
      });
      if (!res.ok) throw new Error(`Pocket TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const wav = resolve(linesDir, `${file}.wav`);
      writeFileSync(wav, Buffer.from(await res.arrayBuffer()));
      const spoken = Date.now();
      await mastering.master(wav, out, thought);
      try { unlinkSync(wav); } catch {}
      const lineAt = lineUrl(file);
      times.set(lineAt, { waited: began - asked, speak: spoken - began, convert: Date.now() - spoken });
      return lineAt;
    });
  }

  return { speak, timesOf: (u) => times.get(u) ?? null };
}

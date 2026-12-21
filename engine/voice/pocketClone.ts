// Pocket voices cloned from the game. Each skill (and each voice a thought borrows) speaks in a
// voice cloned from its own game clips: their clips joined into one WAV, exported once to a
// fast-loading .safetensors (pocket-tts export-voice). If cloning isn't available (no Hugging
// Face token, or the terms not accepted), it's off for 10 minutes and lines use a built-in voice.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { localEnv } from '../utils/env.ts';
import { messageOf, prop, run } from './helpers.ts';
import type { Clips } from './clips.ts';
import type { VoiceLog, VoicePaths, VoiceRef } from './types.ts';

export type PocketClone = {
  // The skill's cloned voice (.safetensors path), or null to use a built-in one.
  clonedVoice(skill: string, refs: VoiceRef[]): Promise<string | null>;
};

export function createPocketClone(repo: string, paths: VoicePaths, clips: Clips, log: VoiceLog): PocketClone {
  const { pocketDir, clipsDir } = paths;
  let cloningOffUntil = 0;
  const pocketVoices = new Map<string, string>(); // skill -> path of its cloned voice, made once

  // A skill's reference: its closest clips joined into one 24 kHz WAV.
  async function referenceWav(skill: string, refs: VoiceRef[]): Promise<string> {
    mkdirSync(pocketDir, { recursive: true });
    const slug = skill.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const wav = resolve(pocketDir, `${slug}.wav`);
    if (!existsSync(wav)) {
      // About 30 s: the most Pocket takes in (it ignores audio past that), from up to 10 clips.
      const picked = await clips.samplesOf(skill, refs, { least: 30, most: 36, clips: 10 });
      const list = resolve(pocketDir, `${slug}.txt`);
      writeFileSync(list, picked.samples.map((p) => `file '${resolve(clipsDir, p.clip.replace(/\.ogg$/, '.wav')).replace(/\\/g, '/')}'`).join('\n'));
      await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-ac', '1', '-ar', '24000', wav]);
    }
    return wav;
  }

  // Lines that need the same new voice at once share the one clone.
  const cloning = new Map<string, Promise<string | null>>();
  function clonedVoice(skill: string, refs: VoiceRef[]): Promise<string | null> {
    if (Date.now() < cloningOffUntil) return Promise.resolve(null);
    const made = pocketVoices.get(skill);
    if (made !== undefined) return Promise.resolve(made);
    let job = cloning.get(skill);
    if (!job) {
      job = cloneOnce(skill, refs).finally(() => cloning.delete(skill));
      cloning.set(skill, job);
    }
    return job;
  }

  async function cloneOnce(skill: string, refs: VoiceRef[]): Promise<string | null> {
    const wav = await referenceWav(skill, refs);
    const out = wav.replace(/\.wav$/, '.safetensors');
    if (!existsSync(out)) {
      const exe = process.env.POCKET_TTS_EXE ?? resolve(homedir(), '.local/bin/pocket-tts.exe');
      const token = localEnv(repo, 'HF_TOKEN') ?? localEnv(repo, 'HUGGINGFACE_API_KEY') ?? process.env.HF_TOKEN ?? process.env.HUGGINGFACE_API_KEY;
      try {
        await run(exe, ['export-voice', wav, out], { env: { ...process.env, ...(token ? { HF_TOKEN: token } : {}) }, timeout: 180_000 });
      } catch (e) {
        cloningOffUntil = Date.now() + 10 * 60_000;
        log(`pocket: no cloning for ${skill} yet, built-in voice instead (${String(prop(e, 'stderr') || messageOf(e)).split('\n').filter(Boolean).slice(-1)[0]})`);
        return null;
      }
      console.log(`[voice] pocket: cloned ${skill} from its game clips`);
    }
    pocketVoices.set(skill, out);
    return out;
  }

  return { clonedVoice };
}

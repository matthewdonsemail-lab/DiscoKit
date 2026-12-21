// The skills' Inworld voices. Inworld clones a skill's voice from the clips of its lines closest
// to what it's saying (bm25, the same search the game already runs), 8 to 28 s of them with
// their words, the way log-cli's voiceClone does (src/extensions/inworld/client.ts).
// The free plan's limits shape the rest (measured 2026-12-20):
//   - at most 5 custom voices: up to POOL skills keep their voice (data/voice/pool.json);
//     a new skill past that replaces the one used longest ago
//   - 2 clone requests a minute: clones are paced, and a 429 waits and tries again
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sha1 } from '../utils/hash.ts';
import { CLONES_PER_MINUTE, DELIVERY, MODEL, POOL } from './constants.ts';
import { lineUrl, messageOf, prop, readJsonFile, statusOf } from './helpers.ts';
import type { Inworld } from './inworld.ts';
import { createPacer } from './queue.ts';
import type { Clips } from './clips.ts';
import type { Delivery, VoiceLog, VoicePaths, VoicePool, VoiceRef } from './types.ts';

export type InworldVoices = {
  // Speak a line in the skill's cloned voice; how: a thought's own delivery.
  speak(skill: string, text: string, refs: VoiceRef[], how: string | null): Promise<string>;
  // A pooled voice to lend: the first of prefer that has one, else the one used last (within only).
  lend(prefer: string[], only: string[] | null): string | null;
};

export function createInworldVoices(paths: VoicePaths, inworld: Inworld, clips: Clips, log: VoiceLog): InworldVoices {
  const { poolFile, linesDir } = paths;

  // The skills that keep a voice, kept across restarts (written only by savePool).
  const pool: VoicePool = existsSync(poolFile) ? (readJsonFile(poolFile) as VoicePool) : {};
  const savePool = () => writeFileSync(poolFile, JSON.stringify(pool, null, 2));
  const forget = (voiceId: string) => inworld.call(`/voices/v1/voices/${encodeURIComponent(voiceId)}`, null, 'DELETE').catch((e: unknown) => log(`could not delete ${voiceId}: ${messageOf(e)}`));

  // Clones go one at a time, no more than CLONES_PER_MINUTE.
  const paced = createPacer(CLONES_PER_MINUTE);

  const making = new Map<string, Promise<string>>(); // skill -> its clone in flight, so two lines share one
  async function voiceOf(skill: string, refs: VoiceRef[]): Promise<string> {
    const kept = pool[skill];
    if (kept) {
      kept.used = Date.now();
      savePool();
      return kept.voiceId;
    }
    const inFlight = making.get(skill);
    if (inFlight) return inFlight;
    const job = (async () => {
      const picked = await clips.samplesOf(skill, refs);
      return paced(async () => {
        // Room for one more under the plan's 5: the skill used longest ago gives its voice up.
        const names = Object.keys(pool);
        if (names.length >= POOL) {
          const oldest = names.sort((a, b) => pool[a]!.used - pool[b]!.used)[0]!;
          await forget(pool[oldest]!.voiceId);
          delete pool[oldest];
        }
        const made = await inworld.call('/voices/v1/voices:clone', {
          displayName: skill.slice(0, 60),
          languageCode: 'en-GB', // log-cli's fallback language; the game's narrator is British
          description: `${skill}, from Disco Elysium's recorded lines`,
          voiceSamples: picked.samples.map((s) => ({ audioData: s.bytes.toString('base64'), transcription: s.text })),
        });
        const voiceId = prop(prop(made, 'voice'), 'voiceId');
        if (typeof voiceId !== 'string' || !voiceId) throw new Error('Inworld answered without a voice id');
        pool[skill] = { voiceId, clips: picked.samples.map((s) => s.clip), seconds: +picked.seconds.toFixed(1), used: Date.now() };
        savePool();
        console.log(`[voice] cloned ${skill} from ${picked.samples.length} clips (${picked.seconds.toFixed(1)} s)`);
        return voiceId;
      });
    })();
    making.set(skill, job);
    try {
      return await job;
    } finally {
      making.delete(skill);
    }
  }

  async function speak(skill: string, text: string, refs: VoiceRef[], how: string | null): Promise<string> {
    inworld.checkCredits();
    for (let attempt = 0; ; attempt++) {
      const voiceId = await voiceOf(skill, refs);
      const file = `${sha1(`${voiceId}|${MODEL}|${text}`)}.mp3`;
      const out = resolve(linesDir, file);
      if (existsSync(out)) return lineUrl(file);
      try {
        const d: Delivery | null = how ? { how, rate: 0.93 } : (DELIVERY[skill] ?? null); // a thought in a borrowed voice keeps its own delivery
        const said = await inworld.call('/tts/v1/voice', { text: d ? `[${d.how}] ${text}` : text, voiceId, modelId: MODEL, audioConfig: { audioEncoding: 'MP3', ...(d ? { speakingRate: d.rate } : {}) } });
        const audio = prop(said, 'audioContent');
        if (typeof audio !== 'string' || !audio) throw new Error('Inworld answered with no audio');
        writeFileSync(out, Buffer.from(audio, 'base64'));
        return lineUrl(file);
      } catch (e) {
        // The voice is gone on Inworld's side (deleted elsewhere): clone it again, once.
        if (attempt === 0 && (statusOf(e) === 404 || /not found/i.test(messageOf(e)))) {
          delete pool[skill];
          savePool();
          continue;
        }
        log(`${skill}: ${messageOf(e)}`);
        throw e;
      }
    }
  }

  function lend(prefer: string[], only: string[] | null): string | null {
    const have = prefer.find((n) => pool[n]);
    if (have) return have;
    return Object.keys(pool).filter((n) => !only || only.includes(n)).sort((a, b) => pool[b]!.used - pool[a]!.used)[0] ?? null;
  }

  return { speak, lend };
}

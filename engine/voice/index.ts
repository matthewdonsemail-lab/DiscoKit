// Each skill's new line, spoken in the game's own voice.
//
// The game's recorded lines (clips.ts) give each skill its voice: the clips of that skill's
// lines closest to what it's saying are cloned, by one of two engines:
//   - Kyutai Pocket TTS (the default, LIFE_TTS=pocket): local, on the CPU, no credits
//     (pocket.ts, pocketClone.ts, pocketServer.ts, mastering.ts)
//   - Inworld (inworld.ts, inworldVoices.ts): cloned voices in a small pool under the free plan
// Clips and spoken lines are cached under data/voice/ (lines.ts); problems go to
// data/voice/voice.log (log.ts).
import { mkdirSync } from 'node:fs';
import { createClips } from './clips.ts';
import { createInworld } from './inworld.ts';
import { createInworldVoices } from './inworldVoices.ts';
import { createLiveLines } from './live.ts';
import { createLines } from './lines.ts';
import { createVoiceLog } from './log.ts';
import { createMastering } from './mastering.ts';
import { voicePaths } from './paths.ts';
import { createPocket } from './pocket.ts';
import { createPocketClone } from './pocketClone.ts';
import { createPocketServer } from './pocketServer.ts';
import { engineOf, pocketUrl } from './settings.ts';
import { messageOf } from './helpers.ts';
import type { LifeVoice, VoiceRef } from './types.ts';

export type { LifeVoice, LineTimes, VoiceRef } from './types.ts';

export function createLifeVoice(repo: string): LifeVoice {
  const paths = voicePaths(repo);
  for (const d of [paths.dir, paths.clipsDir, paths.linesDir]) mkdirSync(d, { recursive: true });
  const log = createVoiceLog(paths.logFile);
  const engine = () => engineOf(repo);

  const clips = createClips(repo, paths, log);
  const inworldVoices = createInworldVoices(paths, createInworld(repo, log), clips, log);

  const server = createPocketServer(repo, pocketUrl(repo));
  const clone = createPocketClone(repo, paths, clips, log);
  const live = createLiveLines();
  const pocket = createPocket(paths, server, clone, createMastering(paths.irDir), live, log);
  const lines = createLines(paths.linesDir);

  // Speak a new line. refs: the skill's closest original lines that have clips, best first.
  // Returns the URL the page plays it from.
  // how: a delivery for a voice that isn't one of the 24 skills (a thought).
  async function speak(skill: string, text: string, refs: VoiceRef[], how: string | null = null, started?: (url: string) => void, wanted?: () => boolean): Promise<string> {
    if (engine() === 'pocket') return pocket.speak(skill, text, refs, !!how, started, wanted); // a thought comes with its own delivery
    return inworldVoices.speak(skill, text, refs, how);
  }

  // A voice already cloned, to lend: the first of these skills that has one, else the one
  // used last. A thought speaks in a borrowed voice, so it never costs a clone or pushes a
  // skill's voice out of the pool.
  // only: the voices that may be lent (the skills'), so one thought never borrows another's.
  function lend(prefer: string[] = [], only: string[] | null = null): string | null {
    if (engine() === 'pocket') return prefer[0] ?? only?.[0] ?? null; // no pool to fill: every voice is free
    return inworldVoices.lend(prefer, only);
  }

  // Pocket TTS loads when a turn begins, not with the game: it holds about 2 GB. It takes
  // about 20 s, while the turn's lines are being written. Called again while they are, so it
  // hasn't gone to sleep by the time there's something to say.
  function prepare(): void {
    if (engine() === 'pocket') server.up().then((up) => (up ? server.send('/keep', { method: 'POST' }) : null)).catch((e: unknown) => log(`pocket: ${messageOf(e)}`));
  }

  return {
    clipFor: clips.clipFor,
    speak,
    prepare,
    serve: (req, res, next) => void live.settled((req.url ?? '').split('?')[0]!.split('/').at(-1)!).then(() => lines.serve(req, res, next)),
    fileOf: lines.fileOf,
    liveOf: live.stream,
    settled: live.settled,
    log,
    lend,
    warm: (skill, refs) => clone.clonedVoice(skill, refs),
    timesOf: pocket.timesOf,
  };
}

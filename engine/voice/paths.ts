// Where the voice keeps its files: clips, spoken lines, the Inworld pool, the log, Pocket's
// cloned voices and the reverb impulse responses, all under data/voice/.
import { resolve } from 'node:path';
import type { VoicePaths } from './types.ts';

export function voicePaths(repo: string): VoicePaths {
  const dir = resolve(repo, 'data/voice');
  return {
    dir,
    clipsDir: resolve(dir, 'clips'),
    linesDir: resolve(dir, 'lines'),
    poolFile: resolve(dir, 'pool.json'),
    logFile: resolve(dir, 'voice.log'),
    pocketDir: resolve(dir, 'pocket'),
    irDir: resolve(dir, 'ir'),
  };
}

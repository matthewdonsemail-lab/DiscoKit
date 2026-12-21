// Which speech engine speaks and where Pocket TTS listens: the repo's .env.local first, then
// the environment. The engine is read fresh each time, so a change works without a restart.
import { localEnv } from '../utils/env.ts';
import { DEFAULT_POCKET_URL } from './constants.ts';

// LIFE_TTS: 'pocket' (the default) or anything else for Inworld.
export const engineOf = (repo: string): string => (localEnv(repo, 'LIFE_TTS') ?? process.env.LIFE_TTS ?? 'pocket').toLowerCase();

// POCKET_TTS_URL, without a trailing slash.
export const pocketUrl = (repo: string): string => (localEnv(repo, 'POCKET_TTS_URL') ?? process.env.POCKET_TTS_URL ?? DEFAULT_POCKET_URL).replace(/\/$/, '');

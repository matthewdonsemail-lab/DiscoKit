// The Inworld API client: its key, one call with 429 retries, and the out-of-credits pause.
//   POST https://api.inworld.ai/voices/v1/voices:clone   base64 WAV samples + transcriptions -> voiceId
//   POST https://api.inworld.ai/tts/v1/voice             text + voiceId + model -> base64 MP3
// The key is INWORLD_API_KEY: this repo's .env.local, else the environment, else log-cli's
// .env.local, else ~/.logCli/.env.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { sleep } from '../utils/async.ts';
import { localEnv } from '../utils/env.ts';
import { INWORLD_API, NO_CREDITS, NO_CREDITS_PAUSE } from './constants.ts';
import { prop } from './helpers.ts';
import type { StatusError, VoiceLog } from './types.ts';

export type Inworld = {
  key(): string | null;
  call(path: string, body: unknown, method?: string): Promise<unknown>;
  // Throws the 402 straight away while Inworld is known to be out of credits.
  checkCredits(): void;
};

export function createInworld(repo: string, log: VoiceLog): Inworld {
  function key(): string | null {
    const local = localEnv(repo, 'INWORLD_API_KEY'); // the repo's .env.local first
    if (local) return local;
    if (process.env.INWORLD_API_KEY?.trim()) return process.env.INWORLD_API_KEY.trim();
    for (const file of [resolve(repo, '../log-cli/.env.local'), resolve(homedir(), '.logCli/.env')]) {
      if (!existsSync(file)) continue;
      const found = /^\s*INWORLD_API_KEY\s*=\s*(.*)$/m.exec(readFileSync(file, 'utf8'))?.[1]?.trim().replace(/^["']|["']$/g, '');
      if (found) return found;
    }
    return null;
  }

  // When Inworld last said the account has no credits. For the next 5 minutes nothing is
  // asked of it, so lines come straight away without a voice instead of waiting to fail.
  let broke = 0;
  let brokeKey: string | null = null;

  // One Inworld call; a rate-limit answer (429) waits and tries again.
  async function call(path: string, body: unknown, method = 'POST'): Promise<unknown> {
    const k = key();
    if (!k) throw new Error('INWORLD_API_KEY is not set (.env.local, environment, log-cli/.env.local or ~/.logCli/.env)');
    if (broke && k !== brokeKey) broke = 0; // a new key: try again straight away
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${INWORLD_API}${path}`, { method, headers: { Authorization: `Basic ${k}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      const read: unknown = await res.json().catch(() => null);
      if (res.ok) return read;
      const said = String(prop(read, 'message') ?? prop(prop(read, 'error'), 'message') ?? '');
      if (res.status === 429 && attempt < 4) {
        const wait = 1000 * (Number(/(\d+) seconds/.exec(said)?.[1]) || 30) + 500;
        log(`${path}: rate limited, waiting ${Math.round(wait / 1000)} s`);
        await sleep(wait);
        continue;
      }
      if (res.status === 402) [broke, brokeKey] = [Date.now(), k]; // out of credits: stop asking for a while
      const err: StatusError = new Error(`Inworld ${res.status}: ${said}`);
      err.status = res.status;
      throw err;
    }
  }

  function checkCredits(): void {
    if (broke && key() !== brokeKey) broke = 0; // a new key since: try it
    if (Date.now() - broke < NO_CREDITS_PAUSE) throw Object.assign(new Error(NO_CREDITS), { status: 402 });
  }

  return { key, call, checkCredits };
}

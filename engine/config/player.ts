// Who's playing: their name and their own handles in log.db. Personal, so never in the code:
// set LIFE_PLAYER_NAME and LIFE_OWNER_HANDLES (comma-separated) in .env.local (gitignored)
// or the environment. Read once, when the engine loads.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { localEnv } from '../utils/env.ts';

// The repo's .env.local: the Vite game and the scripts run from the repo, the Next.js app
// from web/ (and bundles this file, so import.meta.dirname can't be trusted for it).
const repos = [process.cwd(), resolve(process.cwd(), '..')].filter((dir) => existsSync(resolve(dir, '.env.local')));
const setting = (name: string): string | null => repos.map((dir) => localEnv(dir, name)).find(Boolean) ?? process.env[name] ?? null;

// The name the skills and the writer use for the player.
export const PLAYER = setting('LIFE_PLAYER_NAME')?.trim() || 'Player';

// The player's own accounts in log.db, as they appear on its lines ("@handle: ...").
export const OWNER_HANDLES: string[] = (setting('LIFE_OWNER_HANDLES') ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

// Other names the player goes by (comma-separated), never matched as someone else.
export const PLAYER_ALIASES: string[] = [PLAYER, ...(setting('LIFE_PLAYER_ALIASES') ?? '').split(',')].map((n) => n.trim().toLowerCase()).filter(Boolean);

if (!OWNER_HANDLES.length) console.warn('[life] LIFE_OWNER_HANDLES is not set (.env.local): none of your conversations will be recognised as yours');

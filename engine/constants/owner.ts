// Whose life it is: log.db, and the player's own handles in it (config/player.ts).
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { OWNER_HANDLES, PLAYER } from '../config/player.ts';

export const LOG_DB = process.env.LOG_DB ?? resolve(homedir(), '.logCli/log.db');
export const OWNER = OWNER_HANDLES;
export const ME = new Set(['You', ...OWNER]);
export { PLAYER };

// Where the player's code lives, for the writer's tools.
export const REPOS_DIR = resolve(homedir(), '.buzz/REPOS').replace(/\\/g, '/');

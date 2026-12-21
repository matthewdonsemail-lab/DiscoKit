// Is log here? Installed on this computer (its CLI and log.db), or signed in to hosted log.
// The game's repo is set once by createLifeGame, for the search the engine runs on its own.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { LOG_CLI } from './constants.ts';
import { LOG_DB } from '../constants/owner.ts';
import { readAuth } from './store.ts';
import type { LogStatus } from './types.ts';

let repo = process.cwd();
export const logRepo = (): string => repo;
export function setLogRepo(r: string): void {
  repo = resolve(r);
}

export const hasLocalLog = (): boolean => existsSync(LOG_CLI) && existsSync(LOG_DB);
export const hasLocalDb = (): boolean => existsSync(LOG_DB);

export function logStatus(r: string = repo): LogStatus {
  const local = hasLocalLog();
  const signedIn = !!readAuth(r).tokens;
  return { mode: local ? 'local' : signedIn ? 'hosted' : 'none', local, signedIn };
}

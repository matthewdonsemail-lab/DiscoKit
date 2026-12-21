// The SubQ API key: the repo's .env.local first, then the environment, then ~/.buzz/.env.local.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { localEnv } from '../utils/env.ts';

// The repo whose .env.local is read (and where failed replies are kept); createLifeGame sets it.
// Under a bundler (Next.js) import.meta.dirname is undefined, so this only guesses until then.
let repo = import.meta.dirname ? resolve(import.meta.dirname, '../..') : process.cwd();
export const subqRepo = (): string => repo;
export function setSubqRepo(r: string): void {
  repo = r;
}

export function subqKey(): string | null {
  const local = localEnv(repo, 'SUBQ_API_KEY');
  if (local) return local;
  if (process.env.SUBQ_API_KEY) return process.env.SUBQ_API_KEY;
  const file = resolve(homedir(), '.buzz/.env.local');
  if (!existsSync(file)) return null;
  const line = readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith('SUBQ_API_KEY='));
  return line ? line.slice('SUBQ_API_KEY='.length).replace(/^["']|["']$/g, '').trim() : null;
}

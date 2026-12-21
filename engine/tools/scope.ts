// Where the tools may reach. open (the default, as you asked): the tools do what pi's do,
// anything on this machine. safe: the old read-only checks. Set LIFE_TOOLS=safe in
// .env.local to go back. Paths are absolute, ~/…, or relative to your REPOS (open) or the
// workspace, data/agent/ (safe).
import { mkdirSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import { localEnv } from '../utils/env.ts';
import type { ToolScope } from './types.ts';

export const toolMode = (repo: string): string => (localEnv(repo, 'LIFE_TOOLS') ?? process.env.LIFE_TOOLS ?? 'open').toLowerCase();

export function createScope(repo: string): ToolScope {
  const work = resolve(repo, 'data/agent');
  mkdirSync(work, { recursive: true });
  const readable = [resolve(homedir(), '.buzz'), resolve(homedir(), '.logCli'), resolve(repo)];
  const repos = resolve(homedir(), '.buzz/REPOS'); // where bash starts: all your checkouts
  const inside = (p: string, roots: string[]): boolean => roots.some((r) => {
    const rel = relative(r, p);
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  });
  const open = (): boolean => toolMode(repo) === 'open';
  // A path: absolute, ~/…, or relative to your REPOS (open) or the workspace (safe).
  const where = (p: unknown): string => {
    const t = String(p ?? '').replace(/^~(?=[\\/]|$)/, homedir());
    return isAbsolute(t) ? resolve(t) : resolve(open() ? repos : work, t);
  };
  return { work, readable, repos, inside, open, where };
}

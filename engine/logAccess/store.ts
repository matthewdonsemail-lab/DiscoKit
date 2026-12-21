// The sign-in on disk (data/logAuth.json, gitignored): the client DiscoKit registered with
// log, and your access and refresh tokens. Written owner-only.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { readJson } from '../utils/json.ts';
import { AUTH_FILE } from './constants.ts';
import type { AuthFile, RegisteredClient, Tokens } from './types.ts';

const fileOf = (repo: string) => resolve(repo, AUTH_FILE);

export function readAuth(repo: string): AuthFile {
  const saved = readJson<Partial<AuthFile>>(fileOf(repo));
  return { clients: saved?.clients ?? [], tokens: saved?.tokens ?? null };
}

function writeAuth(repo: string, auth: AuthFile): void {
  const file = fileOf(repo);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(auth, null, 1), { mode: 0o600 });
}

export function saveClient(repo: string, client: RegisteredClient): void {
  const auth = readAuth(repo);
  writeAuth(repo, { ...auth, clients: [...auth.clients.filter((c) => c.redirectUri !== client.redirectUri), client] });
}

export function saveTokens(repo: string, tokens: Tokens | null): void {
  writeAuth(repo, { ...readAuth(repo), tokens });
}

// Signing out: the tokens go; the registered client stays, for next time.
export function clearTokens(repo: string): void {
  const auth = readAuth(repo);
  if (!auth.clients.length) return void rmSync(fileOf(repo), { force: true });
  writeAuth(repo, { ...auth, tokens: null });
}

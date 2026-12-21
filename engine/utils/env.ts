// Keys from the repo's own .env.local (see .env.example), read fresh each time so a new key
// works without a restart. They come before the environment and any other file.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function localEnv(repo: string, name: string): string | null {
  const file = resolve(repo, '.env.local');
  if (!existsSync(file)) return null;
  const m = new RegExp(`^\\s*${name}\\s*=\\s*(.*)$`, 'm').exec(readFileSync(file, 'utf8'));
  const value = m?.[1]?.trim().replace(/^["']|["']$/g, '');
  return value || null;
}

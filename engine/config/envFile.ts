// The settings DiscoKit keeps in the repo's .env.local (gitignored), as the Settings screen
// shows them. Secrets never leave the server: the screen only learns whether one is set.
// Only these keys can be read or written this way.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface EnvSetting {
  key: string;
  label: string;
  note: string;
  secret: boolean;
  choices?: string[]; // a pick-one setting
  // Read once when the game starts: a change shows after a restart.
  restart?: boolean;
}

export const ENV_SETTINGS: EnvSetting[] = [
  { key: 'SUBQ_API_KEY', label: 'SubQ API key', note: 'SubQ Savant writes every turn.', secret: true },
  { key: 'HF_TOKEN', label: 'Hugging Face token', note: 'A read token, so Pocket TTS can clone the voices.', secret: true },
  { key: 'INWORLD_API_KEY', label: 'Inworld API key', note: 'Only for Inworld voices.', secret: true },
  { key: 'LIFE_TTS', label: 'Voices', note: 'Pocket: local and free. Inworld: hosted.', secret: false, choices: ['pocket', 'inworld'] },
  { key: 'LIFE_TOOLS', label: 'Tools', note: 'Open: SubQ can act on this computer. Safe: read-only lookups.', secret: false, choices: ['open', 'safe'] },
  { key: 'LIFE_PLAYER_NAME', label: 'Your name', note: 'What the skills call you.', secret: false, restart: true },
  { key: 'LIFE_PLAYER_ALIASES', label: 'Other names', note: 'Comma-separated; never mistaken for someone else.', secret: false, restart: true },
  { key: 'LIFE_OWNER_HANDLES', label: 'Your handles', note: 'Comma-separated: your own accounts in log.', secret: false, restart: true },
];

export interface EnvValue {
  key: string;
  set: boolean;
  value: string | null; // null for a secret, always
}

const fileOf = (repo: string) => resolve(repo, '.env.local');
const known = new Map(ENV_SETTINGS.map((s) => [s.key, s]));
const lineKey = (line: string) => /^\s*([A-Z0-9_]+)\s*=/.exec(line)?.[1] ?? null;
const unquote = (v: string) => v.trim().replace(/^["']|["']$/g, '');

function readLines(repo: string): string[] {
  const file = fileOf(repo);
  return existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/) : [];
}

// Every setting: whether it's set, and its value unless it's a secret.
export function readEnvSettings(repo: string): EnvValue[] {
  const found = new Map<string, string>();
  for (const line of readLines(repo)) {
    const key = lineKey(line);
    if (key && known.has(key)) found.set(key, unquote(line.slice(line.indexOf('=') + 1)));
  }
  return ENV_SETTINGS.map(({ key, secret }) => {
    const v = found.get(key) ?? '';
    return { key, set: v !== '', value: secret ? null : v };
  });
}

// Changes to some settings: a value to set it, '' to clear it. Keys not listed are refused;
// a pick-one setting only takes its choices. Everything else in the file stays as it was.
export function writeEnvSettings(repo: string, changes: Record<string, string>): EnvValue[] {
  for (const [key, value] of Object.entries(changes)) {
    const setting = known.get(key);
    if (!setting) throw new Error(`Not a setting: ${key}`);
    if (typeof value !== 'string' || /[\r\n]/.test(value)) throw new Error(`${setting.label}: one line of text`);
    if (setting.choices && value && !setting.choices.includes(value)) throw new Error(`${setting.label}: one of ${setting.choices.join(', ')}`);
  }
  const lines = readLines(repo);
  const pending = new Map(Object.entries(changes).map(([k, v]) => [k, v.trim()]));
  const out: string[] = [];
  for (const line of lines) {
    const key = lineKey(line);
    if (key && pending.has(key)) {
      const v = pending.get(key)!;
      pending.delete(key);
      out.push(`${key}=${v}`);
    } else out.push(line);
  }
  while (out.length && out.at(-1) === '') out.pop(); // new keys go right after the last line
  for (const [k, v] of pending) out.push(`${k}=${v}`);
  writeFileSync(fileOf(repo), out.join('\n').replace(/\n*$/, '\n'), { mode: 0o600 });
  return readEnvSettings(repo);
}

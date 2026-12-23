// DiscoKit changing itself while he plays. The writer edits its own code with its tools, then
// calls reload: the change is checked (check.ts), a note of it is left in data/reload.json, and
// once the turn has been heard the whole process stops and starts again (web/src/server/reload.ts).
// The note is what the new process knows about the old one: what changed, for the page to
// announce, for a voice to say, and for the next turns to play with (prompt/reload.ts).
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface ReloadNote {
  id: string;
  title: string; // what this version is, in a few words
  changes: string[]; // what's different, in his terms
  voice: string | null; // who speaks first once it's back, and what they say
  line: string | null;
  askedAt: string;
  // ready: checked, waiting for a quiet moment. restarting: the process is going down.
  state: 'ready' | 'restarting' | 'back';
  downAt: string | null;
  backAt: string | null;
  said: boolean; // the line has been spoken
}

export type ReloadAsk = { title?: unknown; changes?: unknown; voice?: unknown; line?: unknown };

const fileOf = (repo: string) => resolve(repo, 'data/reload.json');

export function readReload(repo: string): ReloadNote | null {
  try {
    const n = JSON.parse(readFileSync(fileOf(repo), 'utf8')) as ReloadNote;
    return n && typeof n.id === 'string' && Array.isArray(n.changes) ? n : null;
  } catch {
    return null;
  }
}

function save(repo: string, note: ReloadNote): ReloadNote {
  const file = fileOf(repo);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.new`, JSON.stringify(note, null, 1));
  renameSync(`${file}.new`, file); // whole or not at all: the process may be about to stop
  return note;
}

const line = (v: unknown, most: number): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, most);

export function askReload(repo: string, ask: ReloadAsk): ReloadNote {
  const listed = Array.isArray(ask.changes) ? ask.changes : String(ask.changes ?? '').split('\n');
  const changes = listed.map((c) => line(c, 160).replace(/^[-*•]\s*/, '')).filter(Boolean).slice(0, 6);
  return save(repo, {
    id: randomUUID(),
    title: line(ask.title, 80) || 'A new version of itself',
    changes,
    voice: line(ask.voice, 60) || null,
    line: line(ask.line, 400) || null,
    askedAt: new Date().toISOString(),
    state: 'ready', downAt: null, backAt: null, said: false,
  });
}

export function goingDown(repo: string, now = new Date()): ReloadNote | null {
  const n = readReload(repo);
  return n?.state === 'ready' ? save(repo, { ...n, state: 'restarting', downAt: now.toISOString() }) : null;
}

// Called once by each new process. One that was only waiting has had its restart too.
export function cameBack(repo: string, now = new Date()): ReloadNote | null {
  const n = readReload(repo);
  return n && n.state !== 'back' ? save(repo, { ...n, state: 'back', backAt: now.toISOString() }) : null;
}

// The first voice's line, handed out once however many screens ask for it.
export function takeLine(repo: string, id: string): { voice: string; line: string } | null {
  const n = readReload(repo);
  if (!n || n.id !== id || n.state !== 'back' || n.said || !n.voice || !n.line) return null;
  save(repo, { ...n, said: true });
  return { voice: n.voice, line: n.line };
}

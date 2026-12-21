// The JSON session from before life.db (data/sessions/current.json), moved in once.
import type { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { row } from '../../utils/sqlite.ts';
import { addTurn } from './turns.ts';
import type { Option, Turn } from '../../types/index.ts';

export function migrateJsonSession(db: DatabaseSync, dataDir: string): void {
  const old = resolve(dataDir, 'sessions/current.json');
  if (!existsSync(old) || row<{ n: number }>(db.prepare('select count(*) n from threads'))?.n) return;
  const s = JSON.parse(readFileSync(old, 'utf8')) as { started?: string; options?: Option[]; turns: Turn[] };
  const id = Number(db.prepare('insert into threads (startedAt, options) values (?, ?)').run(s.started ?? new Date().toISOString(), JSON.stringify(s.options ?? [])).lastInsertRowid);
  s.turns.forEach((t, i) => addTurn(db, id, i, t));
  renameSync(old, resolve(dataDir, 'sessions/current.migrated-to-life-db.json'));
  console.log(`[life] moved ${s.turns.length} turns from sessions/current.json into life.db`);
}

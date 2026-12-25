// life.db: the threads, their lines, and the Thought Cabinet. Opened once; columns added
// over time are added here if an older database lacks them.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const hasColumn = (db: DatabaseSync, table: string, column: string) => !!db.prepare(`select 1 from pragma_table_info('${table}') where name = ?`).get(column);

export function openLifeDb(dataDir: string): DatabaseSync {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(resolve(dataDir, 'life.db'));
  db.exec(`
    create table if not exists threads (id integer primary key, startedAt text not null, endedAt text, options text not null default '[]');
    create table if not exists turns (
      id integer primary key, threadId integer not null references threads(id), seq integer not null,
      who text not null, skillId text, cls text, checkLabel text, roll text, text text not null, at text not null);
    create index if not exists turnsByThread on turns(threadId, seq);`);
  // Each spoken line's audio (/api/voice/<file>.mp3), so it can be played again later.
  if (!hasColumn(db, 'turns', 'audio')) db.exec('alter table turns add column audio text');
  // The plan the thinking pass made for the turn, kept on the player's line.
  if (!hasColumn(db, 'turns', 'plan')) db.exec('alter table turns add column plan text');
  if (!hasColumn(db, 'turns', 'planWho')) db.exec('alter table turns add column planWho text');
  if (!hasColumn(db, 'turns', 'timing')) db.exec('alter table turns add column timing text');
  // A thread's compacted past: a summary of its older turns, and the last turn it covers.
  if (!hasColumn(db, 'threads', 'summary')) db.exec('alter table threads add column summary text; alter table threads add column summaryUpTo integer');
  // When each thread was last opened: you can keep several and switch between them.
  if (!hasColumn(db, 'threads', 'openedAt')) db.exec('alter table threads add column openedAt text');
  // The thread's ledger: the reference scenes from the game it follows, and the beats hit.
  if (!hasColumn(db, 'threads', 'ledger')) db.exec('alter table threads add column ledger text');
  // What's settled in the thread, and what's already been put to him (prompt/settled.ts).
  if (!hasColumn(db, 'threads', 'settled')) db.exec('alter table threads add column settled text');
  // The Thought Cabinet: thoughts you've gained, internalizing over a few turns, then held.
  db.exec(`create table if not exists cabinet (thoughtId text primary key, state text not null, gainedAt text not null, turnsLeft integer not null, doneAt text)`);
  // Each in your own terms (game/ownThoughts.ts).
  if (!hasColumn(db, 'cabinet', 'own')) db.exec('alter table cabinet add column own text');
  // The journal's tasks you've marked done, by the task's key (game/journal.ts).
  db.exec('create table if not exists tasksDone (key text primary key, doneAt text not null)');
  // How each one ended, not only that it did: done, failed, expired or dropped (tasks/state.ts).
  if (!hasColumn(db, 'tasksDone', 'status')) db.exec("alter table tasksDone add column status text not null default 'done'");
  if (!hasColumn(db, 'tasksDone', 'result')) db.exec('alter table tasksDone add column result text');
  // The task list itself (engine/tasks/): what's to do, when it's due, who it's for, what came of it.
  db.exec(`create table if not exists tasks (
    id integer primary key, title text not null, detail text not null default '', at text not null,
    dueAt text, voice text, status text not null default 'open', claimedAt text, doneAt text, result text);
    create index if not exists tasksByStatus on tasks(status, dueAt);`);
  return db;
}

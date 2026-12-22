// The journal in life.db: every thread read back for it, and the tasks you've marked done.
import type { DatabaseSync } from 'node:sqlite';
import { rows } from '../../utils/sqlite.ts';
import { toTurn } from './turns.ts';
import { journalOf, type Journal } from '../journal.ts';
import type { ThreadRow, TurnRow } from './rows.ts';

export function readJournal(db: DatabaseSync, open: number): Journal {
  const turns = rows<TurnRow & { threadId: number }>(db.prepare("select * from turns where who = 'You' order by threadId, seq, id"));
  const threads = rows<ThreadRow>(db.prepare('select * from threads')).map((t) => ({
    id: Number(t.id),
    open: Number(t.id) === open,
    turns: turns.filter((x) => Number(x.threadId) === Number(t.id)).map(toTurn),
    options: JSON.parse(t.options),
    settled: JSON.parse(t.settled ?? 'null'),
  }));
  const done = Object.fromEntries(rows<{ key: string; doneAt: string }>(db.prepare('select key, doneAt from tasksDone')).map((r) => [r.key, r.doneAt]));
  return journalOf(threads, done);
}

export function markTask(db: DatabaseSync, key: string, done: boolean): void {
  if (done) db.prepare('insert or replace into tasksDone (key, doneAt) values (?, ?)').run(key, new Date().toISOString());
  else db.prepare('delete from tasksDone where key = ?').run(key);
}

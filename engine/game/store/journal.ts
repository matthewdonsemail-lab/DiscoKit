// The journal in life.db: every thread read back for it, and the tasks you've marked done.
import type { DatabaseSync } from 'node:sqlite';
import { rows } from '../../utils/sqlite.ts';
import { toTurn } from './turns.ts';
import { journalOf, type Journal } from '../journal.ts';
import { finishTask, getTask, listTasks } from '../../tasks/index.ts';
import { syncTasks } from '../../tasks/graph.ts';
import type { ThreadRow, TurnRow } from './rows.ts';

export function readJournal(db: DatabaseSync, open: number, dataDir?: string): Journal {
  const turns = rows<TurnRow & { threadId: number }>(db.prepare("select * from turns where who = 'You' order by threadId, seq, id"));
  const threads = rows<ThreadRow>(db.prepare('select * from threads')).map((t) => ({
    id: Number(t.id),
    open: Number(t.id) === open,
    turns: turns.filter((x) => Number(x.threadId) === Number(t.id)).map(toTurn),
    options: JSON.parse(t.options),
    settled: JSON.parse(t.settled ?? 'null'),
  }));
  const done = Object.fromEntries(rows<{ key: string; doneAt: string }>(db.prepare('select key, doneAt from tasksDone')).map((r) => [r.key, r.doneAt]));
  // The task list itself: life.db is the record, and with a data folder to put it in the
  // graph beside it (tasks.rl) is kept up to date and read back -- the list as links, not rows.
  const list = dataDir ? syncTasks(db, dataDir) : listTasks(db, { status: 'all', limit: 200 });
  return journalOf(threads, done, list);
}

export function markTask(db: DatabaseSync, key: string, done: boolean): void {
  const onList = /^task:(\d+)$/.exec(key);
  if (onList) {
    const id = Number(onList[1]);
    if (done) finishTask(db, id, getTask(db, id)?.result || 'Marked done in the journal');
    else db.prepare("update tasks set status = 'open', doneAt = null, claimedAt = null where id = ?").run(id);
    return;
  }
  if (done) db.prepare('insert or replace into tasksDone (key, doneAt) values (?, ?)').run(key, new Date().toISOString());
  else db.prepare('delete from tasksDone where key = ?').run(key);
}

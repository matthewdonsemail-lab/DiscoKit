// The journal in life.db: every thread read back for it, and the tasks you've marked done.
import type { DatabaseSync } from 'node:sqlite';
import { rows } from '../../utils/sqlite.ts';
import { toTurn } from './turns.ts';
import { journalOf, type Journal, type Marks } from '../journal.ts';
import { getTask, listTasks, transitionTask } from '../../tasks/index.ts';
import type { TaskState } from '../../tasks/state.ts';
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
  // How each entry ended, by its key: when, and in which state (tasks/state.ts).
  const marks: Marks = Object.fromEntries(rows<{ key: string; doneAt: string; status: string; result: string | null }>(db.prepare('select key, doneAt, status, result from tasksDone')).map((r) => [r.key, { doneAt: r.doneAt, status: r.status ?? 'done', result: r.result }]));
  // The task list itself: life.db is the record, and with a data folder to put it in the
  // graph beside it (tasks.rl) is kept up to date and read back -- the list as links, not rows.
  const list = dataDir ? syncTasks(db, dataDir) : listTasks(db, { status: 'all', limit: 200 });
  return journalOf(threads, marks, list);
}

// One move of the machine for one entry, off the list or out of his turns. true and false are
// the old yes/no mark and still mean done and open.
export function markTask(db: DatabaseSync, key: string, to: TaskState | boolean, result?: string): void {
  const want: TaskState = to === true ? 'done' : to === false ? 'open' : to;
  const onList = /^task:(\d+)$/.exec(key);
  if (onList) {
    const id = Number(onList[1]);
    transitionTask(db, id, want, result ?? (want === 'done' ? getTask(db, id)?.result || 'Marked done in the journal' : undefined));
    return;
  }
  if (want === 'open') { db.prepare('delete from tasksDone where key = ?').run(key); return; }
  db.prepare('insert or replace into tasksDone (key, doneAt, status, result) values (?, ?, ?, ?)')
    .run(key, new Date().toISOString(), want, result ?? null);
}

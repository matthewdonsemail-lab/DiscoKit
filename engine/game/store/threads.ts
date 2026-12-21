// Every thread: listing them, starting one, going back to one, closing the open one.
import type { DatabaseSync } from 'node:sqlite';
import { rows } from '../../utils/sqlite.ts';
import type { ThreadSummary } from '../../types/index.ts';

interface ThreadListRow {
  id: number;
  startedAt: string;
  endedAt: string | null;
  lines: number;
  lastAt: string | null;
  firstYou: string | null;
  firstLine: string | null;
  lastLine: string | null;
}

// Every thread with something said in it (and the open one), newest first: when it started,
// how many lines, its first thing you said (or its first line) and its last line.
export function listThreads(db: DatabaseSync, open: number): ThreadSummary[] {
  return rows<ThreadListRow>(
    db.prepare(
      `select t.id, t.startedAt, t.endedAt, count(u.id) lines, max(u.at) lastAt,
         (select text from turns where threadId = t.id and who = 'You' order by seq limit 1) firstYou,
         (select text from turns where threadId = t.id and who != 'Thought' order by seq limit 1) firstLine,
         (select text from turns where threadId = t.id and who != 'Thought' order by seq desc limit 1) lastLine
       from threads t left join turns u on u.threadId = t.id group by t.id
       order by coalesce(max(u.at), t.startedAt) desc`,
    ),
  )
    .filter((t) => t.lines || t.id === open)
    .map((t) => ({ id: Number(t.id), startedAt: t.startedAt, lastAt: t.lastAt ?? t.startedAt, lines: Number(t.lines), title: t.firstYou ?? t.firstLine ?? 'A new thread', last: t.lastLine ?? '', open: t.id === open }));
}

// A new thread beside the others; the one you were in stays as it is, to come back to.
export function newThread(db: DatabaseSync): { ok: true; id: number } {
  const now = new Date().toISOString();
  const id = Number(db.prepare('insert into threads (startedAt, openedAt) values (?, ?)').run(now, now).lastInsertRowid);
  return { ok: true, id };
}

// Go back to a thread, closed or not.
export function openThread(db: DatabaseSync, id: number): { ok: boolean; id?: number; error?: string } {
  const done = db.prepare('update threads set endedAt = null, openedAt = ? where id = ?').run(new Date().toISOString(), Number(id)).changes;
  return done ? { ok: true, id: Number(id) } : { ok: false, error: 'No such thread' };
}

// Close the open thread: the next session starts a new one.
export function closeThreads(db: DatabaseSync): { ok: true } {
  db.prepare('update threads set endedAt = ? where endedAt is null').run(new Date().toISOString());
  return { ok: true };
}

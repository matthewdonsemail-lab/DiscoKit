// Everything he has to do, in one list: the tasks his turns have given him (the journal,
// game/journal.ts) and the ones put on the list (index.ts). What the journal shows him is what
// the voices read, so neither can count something the other hasn't got.
import type { DatabaseSync } from 'node:sqlite';
import { markTask, readJournal } from '../game/store/journal.ts';
import { expireOverdue } from './index.ts';
import { tasksForPlan } from '../prompt/tasks.ts';
import { entryId } from '../prompt/tasks.ts';
import { asState, isClosed, type TaskState } from './state.ts';
import type { JournalTask } from '../game/journal.ts';

export const wholeList = (db: DatabaseSync): JournalTask[] => readJournal(db, 0).tasks;

// The row in the tasks table for one that has one, or null: it's the journal's own.
export function rowOf(t: JournalTask): number | null {
  const n = /^task:(\d+)$/.exec(t.key);
  return n ? Number(n[1]) : null;
}

export function listEntries(db: DatabaseSync, o: { status?: string; voice?: string } = {}): { list: JournalTask[]; open: number } {
  const all = wholeList(db);
  const status = o.status ?? 'open';
  // open is every one still in play, started or not; anything else is one state by name.
  const fits = (t: JournalTask) => {
    const s = asState(t.status, t.doneAt);
    return status === 'all' ? true : status === 'open' ? !isClosed(s) : s === status;
  };
  return { open: all.filter((t) => !isClosed(asState(t.status, t.doneAt))).length, list: all.filter((t) => (!o.voice || t.voice === o.voice) && fits(t)) };
}

// By the id it's shown with: J1.10 or #2. A bare 2 is #2; a bare 1.1 could have been J1.1 or
// J1.10, so it isn't guessed at.
export function findEntry(db: DatabaseSync, id: unknown): JournalTask | null {
  const want = String(id ?? '').trim().replace(/^\[|\]$/g, '').replace(/^(\d+)$/, '#$1').toLowerCase();
  return wholeList(db).find((t) => entryId(t).toLowerCase() === want) ?? null;
}

export const closeEntry = (db: DatabaseSync, t: JournalTask): void => markTask(db, t.key, true);

// Any move of the machine for one entry: done, failed, expired, dropped, or open again.
export const changeEntry = (db: DatabaseSync, t: JournalTask, to: TaskState, result?: string): void => markTask(db, t.key, to, result);

// The task context a turn starts from: the list is swept first, so anything whose due time has
// passed is stamped expired (with why) before the prompt reads it, and the states it reads are
// the states on the record rather than a guess made at read time.
export function taskContext(db: DatabaseSync): string {
  expireOverdue(db);
  return tasksForPlan(wholeList(db));
}

// The task list, kept in life.db: things to do, each with the time it was made, an optional
// time it's due, who it's for, and what came of it. It outlives a turn: a voice can add to it
// or read it through the tasks MCP server (scripts/tasksMcp.ts), and at the start of a turn
// the ones that are due are handed to the voices as jobs to go and do.
import type { DatabaseSync } from 'node:sqlite';
import { row, rows } from '../utils/sqlite.ts';
import { asState, isClosed, move, outOfTime, stateLine, type TaskState } from './state.ts';

export type TaskStatus = TaskState;

export interface Task {
  id: number;
  title: string;
  detail: string;
  at: string; // when it was made
  dueAt: string | null; // when it should be done by, if it ever should
  voice: string | null; // who it's for
  status: TaskStatus;
  claimedAt: string | null;
  doneAt: string | null;
  result: string | null;
}

const now = () => new Date().toISOString();

// A short clock for a line: 18:00 today, or the date when it's another day.
export function when(at: string | null, today = new Date()): string {
  if (!at) return '';
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return at;
  const same = d.toDateString() === today.toDateString();
  return same ? d.toTimeString().slice(0, 5) : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function addTask(db: DatabaseSync, t: { title: string; detail?: string; dueAt?: string | null; voice?: string | null; at?: string }): Task {
  const at = t.at ?? now();
  const info = db.prepare('insert into tasks (title, detail, at, dueAt, voice, status) values (?, ?, ?, ?, ?, ?)')
    .run(t.title.trim().slice(0, 200), (t.detail ?? '').trim(), at, t.dueAt ?? null, t.voice ?? null, 'open');
  return getTask(db, Number(info.lastInsertRowid))!;
}

const asTask = (r: Task): Task => ({ ...r, id: Number(r.id), status: r.status as TaskStatus });

export function getTask(db: DatabaseSync, id: number): Task | null {
  const r = row<Task>(db.prepare('select * from tasks where id = ?'), id);
  return r ? asTask(r) : null;
}

export function listTasks(db: DatabaseSync, o: { status?: TaskStatus | 'all'; voice?: string; limit?: number } = {}): Task[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (o.status && o.status !== 'all') { where.push('status = ?'); args.push(o.status); }
  if (o.voice) { where.push('voice = ?'); args.push(o.voice); }
  args.push(o.limit ?? 40);
  return rows<Task>(db.prepare(`select * from tasks ${where.length ? `where ${where.join(' and ')}` : ''} order by coalesce(dueAt, at) asc, id asc limit ?`), ...args).map(asTask);
}

export function claimTask(db: DatabaseSync, id: number, voice: string | null, at = now()): Task | null {
  const info = db.prepare("update tasks set status = 'claimed', voice = coalesce(?, voice), claimedAt = ? where id = ? and status = 'open'").run(voice, at, id);
  return info.changes ? getTask(db, id) : null;
}

// One move of the state machine, or null when it doesn't allow it (a done one can only be
// reopened, an open one can't be reopened again). A closed state stamps doneAt; going back
// to open clears it, so a revived task is work again.
export function transitionTask(db: DatabaseSync, id: number, to: TaskState, result?: string, at = now()): Task | null {
  const t = getTask(db, id);
  if (!t) return null;
  const from = asState(t.status, t.doneAt);
  const next = move(from, to);
  if (!next) return null;
  const closed = isClosed(next);
  const info = db.prepare('update tasks set status = ?, doneAt = ?, claimedAt = ? , result = coalesce(?, result) where id = ?')
    .run(next, closed ? (t.doneAt ?? at) : null, next === 'claimed' ? (t.claimedAt ?? at) : null, result === undefined ? null : result.slice(0, 4000), id);
  return info.changes ? getTask(db, id) : null;
}

export function finishTask(db: DatabaseSync, id: number, result: string, ok = true, at = now()): Task | null {
  return transitionTask(db, id, ok ? 'done' : 'failed', result, at);
}

// The ones nobody got to in time: open or claimed, due time passed. Stamped expired once,
// with a line saying so, so the count of open work is the truth and the entry keeps its why.
export function expireOverdue(db: DatabaseSync, at = new Date()): number {
  const stamp = at.toISOString();
  let n = 0;
  for (const t of listTasks(db, { status: 'all', limit: 500 })) {
    if (!outOfTime(t, at)) continue;
    if (transitionTask(db, t.id, 'expired', `Ran out of time (was due ${t.dueAt})`, stamp)) n++;
  }
  return n;
}

// Worked on but not finished (drafted, not sent): what came of it is kept and it stays open.
// It stays claimed, so it isn't handed out again every turn from here.
export function noteTask(db: DatabaseSync, id: number, result: string): void {
  db.prepare('update tasks set result = ? where id = ?').run(result.slice(0, 4000), id);
}

// Whether what a voice brought back finished its task: it says so itself, on a line of its own
// (jobText asks for it), which is taken out again. Without one, it isn't finished.
export function outcomeOf(work: string): { finished: boolean; work: string } {
  const line = /^[ \t\-*]*TASK (DONE|STILL OPEN)\b[*:. \t]*(.*)$/im.exec(work);
  if (!line) return { finished: false, work };
  const finished = line[1]!.toUpperCase() === 'DONE';
  const left = finished ? '' : line[2]!.trim();
  return { finished, work: [work.replace(line[0], '').trim(), left ? `- Still to do: ${left}` : ''].filter(Boolean).join('\n') };
}

// Back on the list, for a task taken but not finished: open again, nobody on it.
export function releaseTask(db: DatabaseSync, id: number): void {
  db.prepare("update tasks set status = 'open', claimedAt = null where id = ? and status = 'claimed'").run(id);
}

// One task as a line: what it is, when it's due, what came of it and where it stands.
export function taskLine(t: Task, today = new Date()): string {
  const due = t.dueAt ? ` (due ${when(t.dueAt, today)})` : '';
  const who = t.voice ? ` [${t.voice}]` : '';
  const s = asState(t.status, t.doneAt);
  const state = s === 'open' ? '' : ` -- ${stateLine(s, t.result)}`;
  return `#${t.id}${who}${due} ${t.title}${t.detail ? `: ${t.detail}` : ''}${state}`;
}

// The tasks that are due now and meant for one of these voices: each is claimed for the voice
// it's for, and comes back as the job to go and do. No voice takes two.
export function dueTasks(db: DatabaseSync, names: string[], at = new Date()): Map<string, Task> {
  const out = new Map<string, Task>();
  const stamp = at.toISOString();
  for (const t of listTasks(db, { status: 'open', limit: 50 })) {
    if (t.dueAt && t.dueAt > stamp) continue; // not yet
    if (t.voice && !names.includes(t.voice)) continue;
    const voice = t.voice ?? names.find((n) => !out.has(n));
    if (!voice || out.has(voice)) continue;
    const claimed = claimTask(db, t.id, voice, stamp);
    if (claimed) out.set(voice, claimed);
  }
  return out;
}

// The job as the voice reads it.
export function jobText(t: Task, today = new Date()): string {
  return `Task #${t.id} on your list${t.dueAt ? `, due ${when(t.dueAt, today)}` : ''}: ${t.title}${t.detail ? ` -- ${t.detail}` : ''}. He didn't ask for it just now, so say that first: with tell, that this is off his task list, what it is, and what you're about to do. Then do it with your tools, and say in one or two lines what you did. "work" is about this task and nothing else. Its last line is "TASK DONE" only when all of it has really happened (a message is done when it's sent, not when it's drafted), otherwise "TASK STILL OPEN: <what's left>".`;
}

// The states a task can be in, and the moves allowed between them. One machine for both
// kinds of entry: the ones on the list (life.db's tasks table) and the ones his turns gave
// him (tasksDone). A tick was never the only ending -- something can fail, or run out of
// time, or be dropped -- and the state is what the journal, the page and the prompt read.
// Pure: on a computer and in a browser.
export type TaskState = 'open' | 'claimed' | 'done' | 'failed' | 'expired' | 'dropped';

export const STATES: TaskState[] = ['open', 'claimed', 'done', 'failed', 'expired', 'dropped'];

// Over, but kept: a closed entry still counts as memory, it is just not work any more.
export const CLOSED: TaskState[] = ['done', 'failed', 'expired', 'dropped'];

export const isClosed = (s: TaskState): boolean => CLOSED.includes(s);

// What each state can become. Nothing is thrown away: a failed, expired or dropped one can
// be picked up again, and a done one reopened, because he is the one who decides.
const NEXT: Record<TaskState, TaskState[]> = {
  open: ['claimed', 'done', 'failed', 'expired', 'dropped'],
  claimed: ['open', 'done', 'failed', 'expired', 'dropped'],
  done: ['open'],
  failed: ['open', 'dropped'],
  expired: ['open', 'dropped'],
  dropped: ['open'],
};

export const nextStates = (from: TaskState): TaskState[] => NEXT[from] ?? [];

export const canGo = (from: TaskState, to: TaskState): boolean => from === to || nextStates(from).includes(to);

// The move, or null when the machine doesn't allow it.
export const move = (from: TaskState, to: TaskState): TaskState | null => (canGo(from, to) ? to : null);

// A stored word read as a state: 'claimed' is what the table has always called started, and
// anything unknown with a done time is done, anything else open.
export function asState(status: unknown, doneAt?: string | null): TaskState {
  const s = String(status ?? '');
  if (STATES.includes(s as TaskState)) return s as TaskState;
  return doneAt ? 'done' : 'open';
}

// Out of time: open or claimed, with a due time that has passed. Not written here -- who
// calls this decides whether to stamp it.
export function outOfTime(t: { status?: unknown; doneAt?: string | null; dueAt?: string | null }, now = new Date()): boolean {
  const s = asState(t.status, t.doneAt);
  if (isClosed(s)) return false;
  return !!t.dueAt && String(t.dueAt) < now.toISOString();
}

// How it reads on a line: the word for the state, and what came of it if anything did.
export const LABEL: Record<TaskState, string> = {
  open: 'open',
  claimed: 'started',
  done: 'done',
  failed: "didn't work out",
  expired: 'expired',
  dropped: 'dropped',
};

export function stateLine(s: TaskState, result?: string | null): string {
  const r = result ? `: ${result.replace(/\s+/g, ' ').slice(0, 160)}` : '';
  return `${LABEL[s]}${r}`;
}

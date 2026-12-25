// His whole task list, as the thinking reads it (engine/tasks/whole.ts gathers it).
// Pure: on a computer and in a browser.
import type { JournalTask } from '../game/journal.ts';
import { asState, isClosed, LABEL } from '../tasks/state.ts';

const MOST = 150;
// How many ended ones come along: the memory of the list is longer than the work on it.
const CLOSED_MOST = 25;

// What it's called in the tools: J1.10 for one his journal got from a turn, #2 for one on the list.
export const entryId = (t: JournalTask): string => (t.key.startsWith('task:') ? `#${t.key.slice(5)}` : `J${t.key}`);

const day = (at: string) => {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export function entryLine(t: JournalTask): string {
  const s = asState(t.status, t.doneAt);
  const state = s === 'open' ? '' : `${LABEL[s]} ${day(t.doneAt ?? t.at)}${t.result ? `: ${t.result.replace(/\s+/g, ' ').slice(0, 120)}` : ''}`;
  const more = [day(t.at), t.voice ?? '', state].filter(Boolean).join(', ');
  return `[${entryId(t)}] ${t.title}${more ? ` (${more})` : ''}`;
}

export function tasksForPlan(tasks: JournalTask[]): string {
  const live = tasks.filter((t) => !isClosed(asState(t.status, t.doneAt)));
  const closed = tasks.filter((t) => isClosed(asState(t.status, t.doneAt))).slice(0, CLOSED_MOST);
  if (!live.length && !closed.length) return '';
  const left = live.length - MOST;
  const byState = (s: string) => live.filter((t) => asState(t.status, t.doneAt) === s).length;
  const counts = [
    byState('claimed') ? `${byState('claimed')} started and not finished` : '',
    byState('expired') ? `${byState('expired')} expired` : '',
  ].filter(Boolean).join(', ');
  return `HIS TASKS: ${live.length} still in play${counts ? ` (${counts})` : ''}, newest first, then the ${closed.length} most recently ended. This is all of them, read from his journal a moment ago, the same as his page shows him. It needs no checking: don't open life.db, search files or ask a voice to go and count. (The \`tasks\` table there holds only the few with a #; the rest are kept with the turns they came from.) If a turn above, or anything settled, gives another number, that was wrong: say so once and put the right one under WHAT'S SETTLED.
${live.slice(0, MOST).map(entryLine).join('\n')}${left > 0 ? `\nand ${left} older: mcp_call tasks tasks_list` : ''}${closed.length ? `\nEnded:\n${closed.map(entryLine).join('\n')}` : ''}
- An entry has a state: open, started, done, failed, expired or dropped. Only open and started are work; the rest are kept because they are his memory of what was tried, and an expired or failed one can be picked up again (tasks_reopen) or dropped for good.
- They're here so you know them. Don't bring them up, count them or push him about them unless he asks what there is to do, or what he's on about is one of them.
- When he asks what he has to do, or for the list, all of it goes under THE WORK: grouped by what it's about, ones that are the same thing said twice as one line, and how many that makes. Say which look finished already and how you know. Never "nothing", and never a part of it as if it were the whole.
- One that's really been done, now or in a turn above: mcp_call tasks tasks_finish {"id":"J1.10","result":"..."}. One that turned out impossible, or ran out of time, is not done: tasks_finish {"id":"J1.10","ok":false,...} or {"state":"expired"}. A draft isn't done.
- THE TASK is for something that isn't here yet. The [ids] are for the tools: he never sees them.`;
}

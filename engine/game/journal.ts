// The journal, as the game keeps it: the tasks you've been given, the white checks still
// open to you, and what's been established. All of it is read back from the saved threads:
// a turn's plan names one thing worth doing (THE TASK, prompt/plan.ts), its rolls are saved
// with your lines, and settled facts with the thread. Only which tasks you've done is stored.
// Pure: on a computer and in a browser.
import { sectionOf } from '../prompt/cast.ts';
import type { Settled } from '../prompt/settled.ts';
import type { Difficulty, Option, SpeakerClass, Turn } from '../types/index.ts';

export interface JournalThread {
  id: number;
  open: boolean; // the one you're in: only its options can be rolled now
  turns: Turn[];
  options: Option[];
  settled: Settled | null;
}

export interface JournalTask {
  key: string;
  title: string;
  text: string; // the whole of it: who, what, when
  said: string; // what you'd said when you got it
  at: string;
  doneAt: string | null;
  // For one off the task list (life.db, engine/tasks/): the context it carries with it.
  detail?: string;
  dueAt?: string | null;
  voice?: string | null;
  status?: string;
  result?: string | null;
}

// A task off the list, as the journal reads it -- the shape of engine/tasks/'s Task, without
// importing it, so this file stays usable in a browser.
export interface JournalListTask {
  id: number;
  title: string;
  detail: string;
  at: string;
  dueAt: string | null;
  voice: string | null;
  status: string;
  doneAt: string | null;
  result: string | null;
}

export const listKey = (id: number) => `task:${id}`;

export interface JournalCheck {
  key: string;
  text: string;
  skill: string;
  id: string;
  cls?: SpeakerClass;
  difficulty: Difficulty;
  target: number;
  red: boolean;
  // Not rolled yet; failed, and open again above `beat`; passed; or a red one, gone.
  state: 'open' | 'locked' | 'passed' | 'lost';
  beat?: number;
  at?: string;
}

export interface Journal {
  tasks: JournalTask[];
  checks: JournalCheck[];
  notes: { key: string; text: string; at: string }[];
}

// The task a plan gives, or null when it has none.
export function taskOf(plan: string | null | undefined): { title: string; text: string } | null {
  if (!plan) return null;
  const title = sectionOf(plan, 'THE TASK').split('\n')[0]!.trim().replace(/^["“-]+\s*|["”.]+$/g, '');
  if (!title || /^(none|n\/a|nothing)\b/i.test(title)) return null;
  return { title: title.slice(0, 80), text: sectionOf(plan, 'WHAT WOULD HELP') || title };
}

const recent = <T extends { at?: string }>(l: T[]) => l.sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')));

export function journalOf(threads: JournalThread[], done: Record<string, string>, list: JournalListTask[] = []): Journal {
  const tasks: JournalTask[] = list.map((t) => ({
    key: listKey(t.id),
    title: t.title,
    text: t.detail || t.title,
    said: '',
    at: t.at,
    doneAt: t.status === 'done' ? (t.doneAt ?? t.at) : null,
    detail: t.detail,
    dueAt: t.dueAt,
    voice: t.voice,
    status: t.status,
    result: t.result,
  }));
  const checks = new Map<string, JournalCheck>();
  const notes: Journal['notes'] = [];
  for (const th of threads) {
    const yours = th.turns.filter((t) => t.who === 'You');
    yours.forEach((t, i) => {
      const at = t.at ?? '';
      const task = taskOf(t.plan);
      const key = `${th.id}.${i}`;
      if (task) tasks.push({ key, ...task, said: t.text, at, doneAt: done[key] ?? null });
      const c = t.check && typeof t.check === 'object' ? t.check : null;
      if (!c) return;
      const id = `${th.id}.${c.id}.${t.text.trim().toLowerCase()}`; // rolled again: the last one counts
      checks.set(id, { key: id, text: t.text, skill: c.skill, id: c.id, cls: c.cls, difficulty: c.difficulty, target: c.target, red: !!c.red, state: c.success ? 'passed' : c.red ? 'lost' : 'locked', beat: c.level, at });
    });
    if (th.open) for (const o of th.options) {
      if (!o.skill || !o.id || !o.difficulty || o.failedAt != null) continue;
      const id = `${th.id}.${o.id}.${o.text.trim().toLowerCase()}`;
      if (!checks.has(id)) checks.set(id, { key: id, text: o.text, skill: o.skill, id: o.id, cls: o.cls, difficulty: o.difficulty, target: o.target ?? 0, red: !!o.red, state: 'open', at: yours.at(-1)?.at });
    }
    th.settled?.items.forEach((x, i) => notes.push({ key: `${th.id}.${i}`, text: x.text, at: yours[x.turn - 1]?.at ?? '' }));
  }
  return { tasks: recent(tasks), checks: recent([...checks.values()]), notes: recent(notes) };
}

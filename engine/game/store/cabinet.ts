// The Thought Cabinet in life.db: the thoughts you've gained, the ones in a slot internalizing, and the ones held.
import type { DatabaseSync } from 'node:sqlite';
import { rows } from '../../utils/sqlite.ts';
import { INTERNALIZE_TURNS } from '../../constants/checks.ts';
import type { CabinetRow, OwnThought, Thought } from '../../types/index.ts';

export const cabinetRows = (db: DatabaseSync): CabinetRow[] =>
  rows<Omit<CabinetRow, 'own'> & { own: string | null }>(db.prepare('select * from cabinet order by gainedAt')).map((r) => ({ ...r, own: JSON.parse(r.own ?? 'null') as OwnThought | null }));

// A thought's line in the thread: its name, then what it says.
export const thoughtLine = (t: Thought, text = ''): string => `${t.name} — ${text}`;

// A thought in his own terms, kept; and where the threads show it, that's what it says there.
export function saveOwn(db: DatabaseSync, t: Thought, own: OwnThought): void {
  if (!db.prepare('update cabinet set own = ? where thoughtId = ?').run(JSON.stringify(own), t.id).changes) return; // forgotten meanwhile
  const put = db.prepare("update turns set text = ? where who = 'Thought' and skillId = ? and checkLabel = ?");
  if (own.problem) put.run(thoughtLine(t, own.problem), `thought:${t.id}`, 'Gained');
  if (own.solution) put.run(thoughtLine(t, own.solution), `thought:${t.id}`, 'Internalized');
}

export function gainThought(db: DatabaseSync, id: string): void {
  db.prepare('insert into cabinet (thoughtId, state, gainedAt, turnsLeft) values (?, ?, ?, ?)').run(id, 'gained', new Date().toISOString(), INTERNALIZE_TURNS);
}

// Into a slot: it starts internalizing. False if it isn't there waiting.
export function startThought(db: DatabaseSync, id: string): boolean {
  return !!db.prepare("update cabinet set state = 'internalizing', turnsLeft = ? where thoughtId = ? and state = 'gained'").run(INTERNALIZE_TURNS, id).changes;
}

export function forgetThought(db: DatabaseSync, id: string): boolean {
  return !!db.prepare('delete from cabinet where thoughtId = ?').run(id).changes;
}

// When a thought was last gained (to space them out).
export const lastGained = (db: DatabaseSync): string | null => (db.prepare('select max(gainedAt) at from cabinet').get() as { at: string | null } | undefined)?.at ?? null;

// One turn on: each internalizing thought gets a turn closer; returns the ids that finished.
export function tickCabinet(db: DatabaseSync): string[] {
  const done: string[] = [];
  for (const r of cabinetRows(db).filter((r) => r.state === 'internalizing')) {
    const left = r.turnsLeft - 1;
    if (left <= 0) {
      db.prepare('update cabinet set state = ?, turnsLeft = 0, doneAt = ? where thoughtId = ?').run('internalized', new Date().toISOString(), r.thoughtId);
      done.push(r.thoughtId);
    } else db.prepare('update cabinet set turnsLeft = ? where thoughtId = ?').run(left, r.thoughtId);
  }
  return done;
}

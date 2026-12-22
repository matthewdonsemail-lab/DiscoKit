// The Thought Cabinet in life.db: the thoughts you've gained, the ones in a slot internalizing, and the ones held.
import type { DatabaseSync } from 'node:sqlite';
import { rows } from '../../utils/sqlite.ts';
import { INTERNALIZE_TURNS } from '../../constants/checks.ts';
import type { CabinetRow } from '../../types/index.ts';

export const cabinetRows = (db: DatabaseSync): CabinetRow[] => rows<CabinetRow>(db.prepare('select * from cabinet order by gainedAt'));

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

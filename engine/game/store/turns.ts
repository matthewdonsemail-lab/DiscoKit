// The thread's lines in life.db: adding one, and reading the open thread back.
import type { DatabaseSync } from 'node:sqlite';
import { row, rows } from '../../utils/sqlite.ts';
import type { ThreadRow, TurnRow } from './rows.ts';
import type { LedgerEntry } from '../../prompt/ledger.ts';
import type { Settled } from '../../prompt/settled.ts';
import type { CabinetEntry, Option, SpeakerClass, Thread, Turn } from '../../types/index.ts';

// Adds a line to the thread and returns its row id, which its audio is saved against once spoken.
export function addTurn(db: DatabaseSync, threadId: number, seq: number, t: Turn): number {
  return Number(
    db
      .prepare('insert into turns (threadId, seq, who, skillId, cls, checkLabel, roll, text, at) values (?,?,?,?,?,?,?,?,?)')
      .run(threadId, seq, t.who, t.id ?? null, t.cls ?? null, typeof t.check === 'string' ? t.check : null, t.check && typeof t.check === 'object' ? JSON.stringify(t.check) : null, t.text, t.at ?? new Date().toISOString()).lastInsertRowid,
  );
}

export const toTurn = (t: TurnRow): Turn => ({
  who: t.who,
  id: t.skillId,
  cls: t.cls as SpeakerClass | null,
  check: t.roll ? JSON.parse(t.roll) : t.checkLabel,
  text: t.text,
  at: t.at,
  audio: t.audio ?? null,
  ...(t.plan ? { plan: t.plan, planWho: t.planWho ? JSON.parse(t.planWho) : [] } : {}),
  ...(t.timing ? { timing: JSON.parse(t.timing) } : {}),
});

// The open thread (the last one opened), made if there's none, with its lines and options.
export function currentThread(db: DatabaseSync, cabinet: CabinetEntry[]): Thread {
  let thread = row<ThreadRow>(db.prepare('select * from threads where endedAt is null order by coalesce(openedAt, startedAt) desc, id desc limit 1'));
  if (!thread) {
    const id = db.prepare('insert into threads (startedAt) values (?)').run(new Date().toISOString()).lastInsertRowid;
    thread = row<ThreadRow>(db.prepare('select * from threads where id = ?'), Number(id))!;
  }
  const turns = rows<TurnRow>(db.prepare('select * from turns where threadId = ? order by seq, id'), thread.id).map(toTurn);
  return { id: Number(thread.id), startedAt: thread.startedAt, turns, options: JSON.parse(thread.options) as Option[], cabinet, summary: thread.summary ?? null, summaryUpTo: thread.summaryUpTo ?? -1, ledger: JSON.parse(thread.ledger ?? '[]') as LedgerEntry[], settled: JSON.parse(thread.settled ?? 'null') as Settled | null };
}

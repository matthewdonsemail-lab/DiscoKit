// life.db's rows, as stored.

export interface ThreadRow {
  id: number;
  startedAt: string;
  endedAt: string | null;
  options: string;
  summary: string | null;
  summaryUpTo: number | null;
  openedAt: string | null;
  ledger: string | null;
  settled: string | null;
}

export interface TurnRow {
  id: number;
  threadId: number;
  seq: number;
  who: string;
  skillId: string | null;
  cls: string | null;
  checkLabel: string | null;
  roll: string | null;
  text: string;
  at: string;
  audio: string | null;
  plan: string | null;
  planWho: string | null;
  timing: string | null;
}

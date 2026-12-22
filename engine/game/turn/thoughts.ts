// The Thought Cabinet over a turn: it ticks over before the lines (each internalizing thought
// one turn closer), and after them the ones that finished are announced and one offered by
// the writer may be gained. It waits in the cabinet until you put it in a slot.
import { addTurn, gainThought, lastGained, tickCabinet } from '../store/index.ts';
import type { TurnDeps } from './deps.ts';
import type { Emit, Thought } from '../../types/index.ts';

const TEN_MINUTES = 10 * 60e3;

export function tickThoughts({ ctx, cabinet }: TurnDeps): Thought[] {
  return tickCabinet(ctx.init().db).map((id) => cabinet.thoughtOf(id)).filter((t): t is Thought => !!t);
}

// How the cabinet colours the turn: each thought held or internalizing.
export function cabinetNow({ cabinet }: TurnDeps): string[] {
  return cabinet
    .rows()
    .map((r) => ({ r, t: cabinet.thoughtOf(r.thoughtId) }))
    .filter((x): x is { r: typeof x.r; t: Thought } => !!x.t)
    .map(({ r, t }) => (r.state === 'gained' ? `${t.name} (come to him, not taken up: don't offer it again)` : r.state === 'internalized' ? `${t.name} (internalized, his now): ${t.solution ?? t.problem}` : `${t.name} (internalizing, ${r.turnsLeft} turns left): ${t.problem}`));
}

// Thoughts that finished internalizing this turn, then one newly gained. One he earned by his
// choices (prompt/choices.ts) never waits. Returns the next seq.
export function settleThoughts({ ctx, cabinet }: TurnDeps, { internalized, offeredId, earned = false, threadId, seq, emit }: { internalized: Thought[]; offeredId: string; earned?: boolean; threadId: number; seq: number; emit: Emit }): number {
  const { db } = ctx.init();
  for (const t of internalized) {
    addTurn(db, threadId, seq++, { who: 'Thought', id: `thought:${t.id}`, cls: 'thought', check: 'Internalized', text: `${t.name} — ${t.solution ?? ''}` });
    emit({ type: 'thought', stage: 'internalized', thought: { id: t.id, name: t.name, text: t.solution, effects: t.effects.filter((e) => e.when === 'completion').map((e) => e.bonus) } });
  }
  const offered = cabinet.thoughtOf(offeredId);
  const lastGain = lastGained(db);
  const recently = lastGain && Date.now() - Date.parse(lastGain) < TEN_MINUTES; // never two in quick succession
  if (offered && !cabinet.rows().some((r) => r.thoughtId === offered.id) && (earned || !recently)) {
    gainThought(db, offered.id);
    addTurn(db, threadId, seq++, { who: 'Thought', id: `thought:${offered.id}`, cls: 'thought', check: 'Gained', text: `${offered.name} — ${offered.problem}` });
    emit({ type: 'thought', stage: 'gained', thought: { id: offered.id, name: offered.name, text: offered.problem, effects: [] } });
  }
  return seq;
}

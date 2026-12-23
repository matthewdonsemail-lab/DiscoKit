// The Thought Cabinet over a turn: it ticks over before the lines (each internalizing thought
// one turn closer), and after them the ones that finished are announced and one offered by
// the writer may be gained. It waits in the cabinet until you put it in a slot. What each says
// is his own version (game/ownThoughts.ts), never the game's.
import { canBeHis } from '../ownThoughts.ts';
import { addTurn, gainThought, lastGained, thoughtLine, tickCabinet } from '../store/index.ts';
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
    .map(({ r, t }) => {
      const o = r.own;
      const seed = `(the game's idea, not yet about him: ${t.problem})`;
      return (r.state === 'gained' ? `${t.name} (come to him, not taken up: don't offer it again)` : r.state === 'internalized' ? `${t.name} (internalized, his now): ${o?.solution || o?.problem || seed}` : `${t.name} (internalizing, ${r.turnsLeft} turns left): ${o?.problem || seed}`);
    });
}

// Thoughts that finished internalizing this turn, then one newly gained. One he earned by his
// choices (prompt/choices.ts) never waits. Returns the next seq, and how to tell the page.
export function settleThoughts({ ctx, cabinet }: TurnDeps, { internalized, offeredId, earned = false, threadId, seq }: { internalized: Thought[]; offeredId: string; earned?: boolean; threadId: number; seq: number }): { seq: number; waiting: () => boolean; tell: (emit: Emit) => void } {
  const { db } = ctx.init();
  for (const t of internalized) {
    addTurn(db, threadId, seq++, { who: 'Thought', id: `thought:${t.id}`, cls: 'thought', check: 'Internalized', text: thoughtLine(t, cabinet.his(t).solution) });
  }
  const offered = cabinet.thoughtOf(offeredId);
  const lastGain = lastGained(db);
  const recently = lastGain && Date.now() - Date.parse(lastGain) < TEN_MINUTES; // never two in quick succession
  const gained = !!offered && canBeHis(offered) && !cabinet.rows().some((r) => r.thoughtId === offered.id) && (earned || !recently);
  if (gained) {
    gainThought(db, offered.id);
    addTurn(db, threadId, seq++, { who: 'Thought', id: `thought:${offered.id}`, cls: 'thought', check: 'Gained', text: thoughtLine(offered) });
  }
  const waiting = () => internalized.some((t) => !cabinet.his(t).solution) || (gained && !cabinet.his(offered).problem);
  const tell = (emit: Emit) => {
    for (const t of internalized) emit({ type: 'thought', stage: 'internalized', thought: { id: t.id, name: t.name, text: cabinet.his(t).solution, effects: t.effects.filter((e) => e.when === 'completion').map((e) => e.bonus) } });
    if (gained) emit({ type: 'thought', stage: 'gained', thought: { id: offered.id, name: offered.name, text: cabinet.his(offered).problem, effects: [] } });
  };
  return { seq, waiting, tell };
}

// The Thought Cabinet screen and its actions: the thoughts you've gained, your attributes,
// health and morale, the bonuses your thoughts give, researching and forgetting. What each
// thought says is written from your life (ownThoughts.ts).
import { INTERNALIZE_TURNS } from '../constants/checks.ts';
import { discoveredIn } from '../thoughts/discovered.ts';
import { cabinetRows, startThought, forgetThought as forgetRow } from './store/index.ts';
import { createOwnThoughts, type OwnThoughts } from './ownThoughts.ts';
import { ALL_SLOTS } from './sheet.ts';
import type { CharacterApi, Progress } from './character.ts';
import type { GameContext } from './context.ts';
import type { CabinetEntry, CabinetRow, DiscoveredEvidence, Thought, ThoughtEffect } from '../types/index.ts';

export interface CabinetThought {
  id: string;
  name: string;
  problem: string;
  solution?: string;
  effects: ThoughtEffect[];
  state: string;
  gainedAt: string;
  turnsLeft: number;
  percent: number;
  lines: number;
  pairs: number;
  strength: number;
  situations: string[];
  evidence: DiscoveredEvidence[];
  from: string[]; // what you said that it's made of
}

export interface CabinetView {
  attributes: Record<string, number>;
  slots: { used: number; open: number; all: number };
  total: number; // thoughts there are in the game to come to you
  health: { now: number; max: number };
  morale: { now: number; max: number };
  bonuses: { thought: string; bonus?: string; label?: string }[];
  progress: Progress;
  thoughts: CabinetThought[];
  writing: boolean; // some are still being put into your words
}

type Result = { ok: boolean; error?: string; progress?: Progress };

export interface CabinetApi {
  rows(): CabinetRow[];
  thoughtOf(id: string): Thought | undefined;
  // A thought as it is for him: what it says, his. Empty where that isn't written yet.
  his(t: Thought): Thought;
  own: OwnThoughts;
  list(): CabinetEntry[];
  view(): CabinetView;
  research(id: string): Result;
  forget(id: string): Result;
}

export function createCabinet(ctx: GameContext, me: CharacterApi): CabinetApi {
  const rows = () => cabinetRows(ctx.init().db);
  const thoughtOf = (id: string) => ctx.init().thoughts.find((t) => t.id === id);
  const own = createOwnThoughts(ctx, thoughtOf);
  const his = (t: Thought): Thought => {
    const o = rows().find((r) => r.thoughtId === t.id)?.own;
    return { ...t, problem: o?.problem ?? '', solution: o?.solution ?? '' };
  };
  const inSlots = () => rows().filter((r) => r.state !== 'gained');
  const list = (): CabinetEntry[] =>
    rows().map((r) => {
      const t = thoughtOf(r.thoughtId);
      return { ...r, name: t?.name, problem: r.own?.problem ?? '', solution: r.own?.solution ?? '', effects: t?.effects ?? [] };
    });

  function view(): CabinetView {
    const { thoughts } = ctx.init();
    const mine = rows();
    // What in your messages bears each one out (scripts/pairThoughts.py).
    const found = discoveredIn(ctx.repo);
    const bonuses: CabinetView['bonuses'] = [];
    for (const r of inSlots()) {
      const t = thoughtOf(r.thoughtId);
      for (const e of t?.effects ?? []) if (t && e.when === (r.state === 'internalized' ? 'completion' : 'research')) bonuses.push({ thought: t.name, bonus: e.bonus, label: e.label });
    }
    const writing = own.fill();
    return {
      writing,
      attributes: me.sheet().attributes,
      slots: { used: inSlots().length, open: me.slots(), all: ALL_SLOTS },
      // In the game health is as deep as your Endurance, morale as deep as your Volition.
      // Failed checks wear them down (game/outcomes.ts).
      ...me.condition(),
      bonuses,
      progress: me.progress(),
      total: thoughts.length,
      // Only the ones that have come to you: the rest you find out about when they do. What a
      // thought turns out to be stays hidden until it's internalized.
      thoughts: mine.flatMap((r) => {
        const t = thoughtOf(r.thoughtId);
        if (!t) return [];
        const f = found[t.id];
        const done = r.state === 'internalized';
        return [{
          id: t.id, name: t.name, problem: r.own?.problem ?? '', solution: done ? r.own?.solution ?? '' : undefined, from: r.own?.from ?? [], effects: done ? t.effects : t.effects.filter((e) => e.when === 'research'),
          state: r.state, gainedAt: r.gainedAt, turnsLeft: r.turnsLeft,
          // How far along: 4 turns to internalize.
          percent: done ? 100 : r.state === 'gained' ? 0 : Math.round(((INTERNALIZE_TURNS - r.turnsLeft) / INTERNALIZE_TURNS) * 100),
          lines: (t.lines ?? []).filter((l) => l.clip).length,
          pairs: f?.pairs ?? 0,
          strength: f?.strength ?? 0,
          situations: f?.situations ?? [],
          evidence: f?.evidence ?? [],
        }];
      }),
    };
  }

  return {
    rows,
    thoughtOf,
    his,
    own,
    list,
    view,
    // Internalize a thought you've gained: into a free slot, for 4 turns. One that hasn't come
    // to you yet, or is already in a slot, can't be.
    research(id) {
      const t = thoughtOf(String(id));
      if (!t) return { ok: false, error: 'No such thought' };
      const r = rows().find((x) => x.thoughtId === t.id);
      if (!r) return { ok: false, error: "This thought hasn't come to you yet" };
      if (r.state !== 'gained') return { ok: false, error: 'Already in a slot' };
      if (inSlots().length >= me.slots()) return { ok: false, error: 'No free slot: open one or forget a thought first' };
      startThought(ctx.init().db, t.id);
      return { ok: true };
    },
    // Forget a thought: out of the cabinet. Like the game, it costs a skill point.
    forget(id) {
      if (!inSlots().some((r) => r.thoughtId === String(id))) return { ok: false, error: 'Not in a slot' };
      if (me.progress().available < 1) return { ok: false, error: 'No skill point to spend on forgetting' };
      if (!forgetRow(ctx.init().db, String(id))) return { ok: false, error: 'Not in your cabinet' };
      me.spendOnForgetting();
      return { ok: true, progress: me.progress() };
    },
  };
}

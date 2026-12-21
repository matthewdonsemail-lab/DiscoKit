// The Thought Cabinet screen and its actions: every thought (yours marked), your attributes,
// health and morale, the bonuses your thoughts give, researching and forgetting.
import { CABINET_SLOTS, INTERNALIZE_TURNS } from '../constants/checks.ts';
import { discoveredIn } from '../thoughts/discovered.ts';
import { cabinetRows, gainThought, forgetThought as forgetRow } from './store/index.ts';
import type { CharacterApi, Progress } from './character.ts';
import type { GameContext } from './context.ts';
import type { CabinetEntry, CabinetRow, DiscoveredEvidence, Thought, ThoughtEffect } from '../types/index.ts';

export interface CabinetThought {
  id: string;
  name: string;
  problem: string;
  solution?: string;
  effects: ThoughtEffect[];
  state: string | null;
  gainedAt: string | null;
  turnsLeft: number | null;
  percent: number;
  lines: number;
  discovered: boolean;
  pairs: number;
  strength: number;
  situations: string[];
  evidence: DiscoveredEvidence[];
}

export interface CabinetView {
  attributes: Record<string, number>;
  health: { now: number; max: number };
  morale: { now: number; max: number };
  bonuses: { thought: string; bonus?: string; label?: string }[];
  progress: Progress;
  thoughts: CabinetThought[];
}

type Result = { ok: boolean; error?: string; progress?: Progress };

export interface CabinetApi {
  rows(): CabinetRow[];
  thoughtOf(id: string): Thought | undefined;
  list(): CabinetEntry[];
  view(): CabinetView;
  research(id: string): Result;
  forget(id: string): Result;
}

export function createCabinet(ctx: GameContext, me: CharacterApi): CabinetApi {
  const rows = () => cabinetRows(ctx.init().db);
  const thoughtOf = (id: string) => ctx.init().thoughts.find((t) => t.id === id);
  const list = (): CabinetEntry[] =>
    rows().map((r) => {
      const t = thoughtOf(r.thoughtId);
      return { ...r, name: t?.name, problem: t?.problem, solution: t?.solution, effects: t?.effects ?? [] };
    });

  function view(): CabinetView {
    const { skills, thoughts } = ctx.init();
    const mine = new Map(rows().map((r) => [r.thoughtId, r]));
    // Which thoughts your messages have turned up (scripts/pairThoughts.py), and why.
    const found = discoveredIn(ctx.repo);
    const bonuses: CabinetView['bonuses'] = [];
    for (const r of mine.values()) {
      const t = thoughtOf(r.thoughtId);
      for (const e of t?.effects ?? []) if (t && e.when === (r.state === 'internalized' ? 'completion' : 'research')) bonuses.push({ thought: t.name, bonus: e.bonus, label: e.label });
    }
    const attrs: Record<string, number[]> = {};
    for (const s of skills) (attrs[s.attribute] ??= []).push(me.levelOf(s.id));
    return {
      attributes: Object.fromEntries(Object.entries(attrs).map(([a, l]) => [a, Math.round(l.reduce((x, y) => x + y, 0) / l.length)])),
      // In the game health is as deep as your Endurance, morale as deep as your Volition.
      health: { now: me.levelOf('endurance'), max: me.levelOf('endurance') },
      morale: { now: me.levelOf('volition'), max: me.levelOf('volition') },
      bonuses,
      progress: me.progress(),
      thoughts: thoughts.map((t) => {
        const r = mine.get(t.id);
        const f = found[t.id];
        return {
          id: t.id, name: t.name, problem: t.problem, solution: t.solution, effects: t.effects,
          state: r?.state ?? null, gainedAt: r?.gainedAt ?? null, turnsLeft: r?.turnsLeft ?? null,
          // How far along: 4 turns to internalize.
          percent: r ? (r.state === 'internalized' ? 100 : Math.round(((INTERNALIZE_TURNS - r.turnsLeft) / INTERNALIZE_TURNS) * 100)) : 0,
          lines: (t.lines ?? []).filter((l) => l.clip).length,
          // Discovered from your messages (or already yours), how much, and the messages that show it.
          discovered: !!(r || f?.discovered),
          pairs: f?.pairs ?? 0,
          strength: f?.strength ?? 0,
          situations: f?.situations ?? [],
          evidence: f?.evidence ?? [],
        };
      }),
    };
  }

  return {
    rows,
    thoughtOf,
    list,
    view,
    // Research a discovered thought: into a free slot (12, as in the game), internalizing
    // over 4 turns. A thought you haven't discovered, or one you already hold, can't be.
    research(id) {
      const t = thoughtOf(String(id));
      if (!t) return { ok: false, error: 'No such thought' };
      if (rows().some((r) => r.thoughtId === t.id)) return { ok: false, error: 'Already in your cabinet' };
      if (rows().length >= CABINET_SLOTS) return { ok: false, error: 'No free slot: forget a thought first' };
      if (!discoveredIn(ctx.repo)[t.id]?.discovered) return { ok: false, error: "You haven't discovered this thought yet" };
      gainThought(ctx.init().db, t.id);
      return { ok: true };
    },
    // Forget a thought: out of the cabinet. Like the game, it costs a skill point.
    forget(id) {
      if (me.progress().available < 1) return { ok: false, error: 'No skill point to spend on forgetting' };
      if (!forgetRow(ctx.init().db, String(id))) return { ok: false, error: 'Not in your cabinet' };
      me.spendOnForgetting();
      return { ok: true, progress: me.progress() };
    },
  };
}

// The Thought Cabinet screen (/api/cabinet): the thoughts that have come to you, your
// attributes, health and morale, bonuses from your thoughts, experience and skill points.
import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export type Effect = { when: 'research' | 'completion' | string; bonus: string; label: string };
export type CabinetThought = {
  id: string;
  name: string;
  problem: string;
  solution?: string | null; // once it's internalized
  effects: Effect[];
  // Gained: come to you, waiting for a slot.
  state: 'gained' | 'internalizing' | 'internalized';
  gainedAt: string;
  turnsLeft: number;
  percent: number;
  lines: number;
  // What in your messages bears it out (scripts/pairThoughts.py): the pairs kept, how strong, in which situations.
  pairs: number;
  strength: number;
  situations: string[];
  from?: string[]; // what you said that it's made of
  evidence: { situation: string; thought: string; text: string; at: string; platform: string; with: string[] }[];
};
export type Progress = { xp: number; into: number; next: number; earned: number; spent: number; available: number };
export type CabinetView = {
  attributes: Record<string, number>;
  slots?: { used: number; open: number; all: number };
  total?: number;
  health: { now: number; max: number };
  morale: { now: number; max: number };
  bonuses: { thought: string; bonus: string; label: string }[];
  progress: Progress;
  thoughts: CabinetThought[];
  writing?: boolean; // some are still being put into your words
};
export type Sort = 'status' | 'date' | 'az';

const cabinetSlice = createSlice({
  name: 'cabinet',
  initialState: { view: null as CabinetView | null, selected: null as string | null, sort: 'status' as Sort, tab: 'problem' as 'problem' | 'solution' },
  reducers: {
    setView(state, a: PayloadAction<CabinetView>) {
      state.view = { ...a.payload, thoughts: a.payload.thoughts.filter((t) => t.state && t.gainedAt) };
      // Start on your newest thought, else the first.
      if (!state.selected || !state.view.thoughts.some((t) => t.id === state.selected)) {
        const mine = [...state.view.thoughts].sort((x, y) => y.gainedAt.localeCompare(x.gainedAt));
        state.selected = mine[0]?.id ?? null;
      }
    },
    select(state, a: PayloadAction<string>) {
      state.selected = a.payload;
      const t = state.view?.thoughts.find((x) => x.id === a.payload);
      state.tab = t?.state === 'internalized' ? 'solution' : 'problem';
    },
    sortBy(state, a: PayloadAction<Sort>) {
      state.sort = a.payload;
    },
    tab(state, a: PayloadAction<'problem' | 'solution'>) {
      state.tab = a.payload;
    },
  },
});

export const cabinet = cabinetSlice.actions;
export default cabinetSlice.reducer;

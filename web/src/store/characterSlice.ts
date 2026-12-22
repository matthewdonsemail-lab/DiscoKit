// Your character from the server (/api/stats): your sheet, your thoughts' effects, what your
// messages suggest, and the Thought Cabinet.
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { Progress, Sheet } from '../../../engine/game/sheet';

export type SkillStat = {
  name: string;
  attribute: 'Intellect' | 'Psyche' | 'Physique' | 'Motorics';
  level: number;
  z: number;
  share: number;
  evidence: { text: string; at: string; platform: string }[];
};
export type CabinetThought = {
  thoughtId: string;
  name: string;
  state: 'gained' | 'internalizing' | 'internalized';
  turnsLeft: number;
  problem: string;
  solution: string | null;
  effects: { when: string; bonus: string; label: string }[];
};
export type Stats = {
  at: string;
  messages: number;
  skills: Record<string, SkillStat>;
  attributes: Record<string, number>;
  sheet?: Sheet & { bonus: Record<string, number> }; // yours, and what your thoughts add
  levels: Record<string, number>; // what the game rolls with
  condition?: { health: { now: number; max: number }; morale: { now: number; max: number } }; // failed checks wear them down
  cabinet: CabinetThought[];
  progress?: Progress;
};

const characterSlice = createSlice({
  name: 'character',
  initialState: { stats: null as Stats | null },
  reducers: {
    setStats(state, a: PayloadAction<Stats | null>) {
      state.stats = a.payload;
    },
  },
});

export const character = characterSlice.actions;
export default characterSlice.reducer;

// Your character from the server (/api/stats): levels read from your messages, any you've
// set yourself, your thoughts' effects, and the Thought Cabinet.
import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export type SkillStat = {
  name: string;
  attribute: 'Intellect' | 'Psyche' | 'Physique' | 'Motorics';
  level: number;
  z: number;
  share: number;
  lift: number;
  evidence: { text: string; at: string; platform: string }[];
};
export type CabinetThought = {
  thoughtId: string;
  name: string;
  state: 'internalizing' | 'internalized';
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
  character: Record<string, number> | null; // levels you set on the character page
  levels: Record<string, number>; // what the game rolls with: yours, plus your thoughts' effects
  cabinet: CabinetThought[];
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

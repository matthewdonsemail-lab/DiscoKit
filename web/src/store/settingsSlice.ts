// Sound and pacing settings, kept in the browser like before.
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { Volumes } from '~/lib/audio';

// pace: 'continue' waits on CONTINUE after each line, like the game; 'auto' waits too, but
// moves on by itself 7 s after the line's voice ends; 'flow' plays straight through.
export type Pace = 'continue' | 'auto' | 'flow';
type Settings = { volumes: Volumes; muted: boolean; pace: Pace };
const DEFAULTS: Settings = { volumes: { master: 0.5, ambience: 0.35, effects: 0.6, music: 0.4 }, muted: false, pace: 'continue' };

// The same keys the HTML version used, so your levels carry over.
export function readSettings(): Settings {
  if (typeof localStorage === 'undefined') return DEFAULTS;
  const volumes = JSON.parse(localStorage.getItem('lifeVolume') ?? 'null') ?? DEFAULTS.volumes;
  const saved = localStorage.getItem('lifePace');
  const pace: Pace = saved === 'flow' || saved === 'auto' ? saved : 'continue';
  return { volumes: { ...DEFAULTS.volumes, ...volumes }, muted: localStorage.getItem('lifeMuted') === '1', pace };
}
const persist = (s: Settings) => {
  localStorage.setItem('lifeVolume', JSON.stringify(s.volumes));
  localStorage.setItem('lifeMuted', s.muted ? '1' : '0');
  localStorage.setItem('lifePace', s.pace);
};

const settingsSlice = createSlice({
  name: 'settings',
  initialState: DEFAULTS,
  reducers: {
    hydrate: (_s, a: PayloadAction<Settings>) => a.payload,
    setVolume(state, a: PayloadAction<{ which: keyof Volumes; value: number }>) {
      state.volumes[a.payload.which] = a.payload.value;
      if (a.payload.which === 'master') state.muted = false;
      persist(state);
    },
    setPace(state, a: PayloadAction<Pace>) {
      state.pace = a.payload;
      persist(state);
    },
    toggleMute(state) {
      state.muted = !state.muted;
      persist(state);
    },
  },
});

export const settings = settingsSlice.actions;
export default settingsSlice.reducer;

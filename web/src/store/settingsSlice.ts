// Sound settings, from the bottom-left menu, kept in the browser like before.
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { Volumes } from '~/lib/audio';

type Settings = { volumes: Volumes; muted: boolean };
const DEFAULTS: Settings = { volumes: { master: 0.5, ambience: 0.35, effects: 0.6 }, muted: false };

// The same keys the HTML version used, so your levels carry over.
export function readSettings(): Settings {
  if (typeof localStorage === 'undefined') return DEFAULTS;
  const volumes = JSON.parse(localStorage.getItem('lifeVolume') ?? 'null') ?? DEFAULTS.volumes;
  return { volumes: { ...DEFAULTS.volumes, ...volumes }, muted: localStorage.getItem('lifeMuted') === '1' };
}
const persist = (s: Settings) => {
  localStorage.setItem('lifeVolume', JSON.stringify(s.volumes));
  localStorage.setItem('lifeMuted', s.muted ? '1' : '0');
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
    toggleMute(state) {
      state.muted = !state.muted;
      persist(state);
    },
  },
});

export const settings = settingsSlice.actions;
export default settingsSlice.reducer;

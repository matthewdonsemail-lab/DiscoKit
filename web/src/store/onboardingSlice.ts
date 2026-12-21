// The way in: sign in with log, three shots of what DiscoKit does, a tour of the screen,
// then you're ready to play. Shown once (remembered in the browser), and the sign-in again
// whenever you try to play with no log to read your life from.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

// local: log is installed on this computer. hosted: signed in with log. none: neither yet.
export type LogMode = 'local' | 'hosted' | 'none';
export type LogStatus = { mode: LogMode; local: boolean; signedIn: boolean };

export type Step = 'signin' | 'shots' | 'tour' | 'ready';

type Onboarding = {
  step: Step | null; // null: playing, nothing over the game
  log: LogStatus | null; // null until the server has said
  // Why the sign-in is showing: the first visit, or a message sent with no log.
  reason: 'first' | 'needLog';
  error: string | null; // a sign-in that came back with an error
};

const initialState: Onboarding = { step: null, log: null, reason: 'first', error: null };

const DONE_KEY = 'discokitOnboarded';
export const onboarded = (): boolean => typeof localStorage !== 'undefined' && localStorage.getItem(DONE_KEY) === '1';

const onboardingSlice = createSlice({
  name: 'onboarding',
  initialState,
  reducers: {
    setLog(state, a: PayloadAction<LogStatus>) {
      state.log = a.payload;
    },
    show(state, a: PayloadAction<{ step: Step; reason?: Onboarding['reason']; error?: string | null }>) {
      state.step = a.payload.step;
      state.reason = a.payload.reason ?? state.reason;
      state.error = a.payload.error ?? null;
    },
    // Tried to play with no log: the sign-in, saying why.
    needLog(state) {
      state.step = 'signin';
      state.reason = 'needLog';
      state.error = null;
    },
    finish(state) {
      state.step = null;
      state.error = null;
      localStorage.setItem(DONE_KEY, '1');
    },
    close(state) {
      state.step = null;
      state.error = null;
    },
  },
});

export const onboarding = onboardingSlice.actions;
export default onboardingSlice.reducer;

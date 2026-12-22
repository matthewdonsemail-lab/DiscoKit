// One store for the whole app: the game, your sound settings, your character and your cabinet.
import { configureStore } from '@reduxjs/toolkit';
import gameReducer from './gameSlice';
import settingsReducer from './settingsSlice';
import characterReducer from './characterSlice';
import cabinetReducer from './cabinetSlice';
import onboardingReducer from './onboardingSlice';

export const makeStore = () =>
  configureStore({
    reducer: {
      game: gameReducer,
      settings: settingsReducer,
      character: characterReducer,
      cabinet: cabinetReducer,
      onboarding: onboardingReducer,
    },
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];

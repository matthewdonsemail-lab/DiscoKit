// One store for the whole app: the game, your sound settings, your character, and the
// skill editor's own slices (from the skill-editor submodule, unchanged), so the
// character page's editor and the game share your levels.
import { configureStore } from '@reduxjs/toolkit';
import gameReducer from './gameSlice';
import settingsReducer from './settingsSlice';
import characterReducer from './characterSlice';
import cabinetReducer from './cabinetSlice';
import onboardingReducer from './onboardingSlice';
import attributesReducer from '@/redux/slices/attributesSlice';
import skillsReducer from '@/redux/slices/skillsSlice';
import selectedSkillReducer from '@/redux/slices/selectedSkillSlice';
import signatureReducer from '@/redux/slices/signatureSlice';

export const makeStore = () =>
  configureStore({
    reducer: {
      game: gameReducer,
      settings: settingsReducer,
      character: characterReducer,
      cabinet: cabinetReducer,
      onboarding: onboardingReducer,
      // The skill editor's, by the names its components read.
      attributes: attributesReducer,
      skills: skillsReducer,
      selectedSkill: selectedSkillReducer,
      signature: signatureReducer,
    },
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];

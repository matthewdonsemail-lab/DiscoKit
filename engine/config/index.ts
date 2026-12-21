// Settings that come from .env.local or the environment, not the code.
export { PLAYER, OWNER_HANDLES, PLAYER_ALIASES } from './player.ts';
export { ENV_SETTINGS, readEnvSettings, writeEnvSettings, type EnvSetting, type EnvValue } from './envFile.ts';

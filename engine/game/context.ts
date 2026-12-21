// What every part of the game shares: where things are, the voice and the tools, and the
// game's state (life.db, the skills, the thoughts, the cast), loaded on first use.
import type { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { createLifeVoice, type LifeVoice } from '../voice/index.ts';
import { createTools } from '../tools/index.ts';
import { loadCast } from '../cast/index.ts';
import { loadStats } from '../stats/index.ts';
import { LOG_DB } from '../constants/owner.ts';
import { GAME_FILES, REPO_FILES } from '../constants/files.ts';
import { readJson } from '../utils/json.ts';
import { openLifeDb, migrateJsonSession } from './store/index.ts';
import type { Prefix } from '../prompt/prefix.ts';
import type { CallTool, Cast, Skill, SkillCards, Stats, Thought } from '../types/index.ts';

export interface GameOptions {
  // The game folder (discoelysiumgame/): skills/, data/thoughts.json, data/pairs.json.
  root: string;
  // The game's own database (data/disco-api/disco.db).
  gameDb: string;
  // The project folder, where data/ lives. Given by the caller, because a bundler
  // (Next.js) moves these files and import.meta.dirname would point inside its build.
  repo?: string;
}

export interface GameState {
  skills: Skill[];
  db: DatabaseSync;
  thoughts: Thought[];
  cast: Cast;
  prefix: Prefix | null;
  stats: Stats | null;
  cards?: SkillCards;
  lastPrompt?: number | null;
}

export interface GameContext {
  repo: string;
  root: string;
  gameDb: string;
  voice: LifeVoice;
  tools: CallTool;
  // A file under the repo (data/...).
  file: (path: string) => string;
  init: () => GameState;
  // The state if it's loaded, without loading it.
  peek: () => GameState | undefined;
}

export function createContext({ root, gameDb, repo = resolve(import.meta.dirname, '../..') }: GameOptions): GameContext {
  const voice = createLifeVoice(repo);
  const tools: CallTool = createTools(repo); // pi's read, write, edit and bash, scoped (tools/)
  const file = (path: string) => resolve(repo, path);
  const dataDir = resolve(root, '..', 'data');
  let state: GameState | undefined;
  const init = (): GameState => {
    if (state) return state;
    const skills = readJson<Skill[]>(resolve(root, GAME_FILES.skills));
    if (!skills) throw new Error(`No skills in ${resolve(root, GAME_FILES.skills)}`);
    const db = openLifeDb(dataDir);
    const thoughts = readJson<Thought[]>(resolve(root, GAME_FILES.thoughts)) ?? [];
    state = { skills, db, thoughts, cast: loadCast(gameDb, skills, voice.clipFor), prefix: null, stats: loadStats(LOG_DB, skills, file(REPO_FILES.stats)) };
    migrateJsonSession(db, dataDir);
    return state;
  };
  return { repo, root, gameDb, voice, tools, file, init, peek: () => state };
}

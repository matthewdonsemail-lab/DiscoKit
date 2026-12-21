// Where the game keeps things, relative to the repo (data/) or the game folder (discoelysiumgame/).

export const REPO_FILES = {
  stats: 'data/stats.json',
  weights: 'data/weights.json',
  character: 'data/character.json',
  cards: 'data/skillCards.json',
  discovered: 'data/thoughts-discovered.json',
  notes: 'data/agent/notes.md',
  replies: 'data/replies',
} as const;

export const GAME_FILES = {
  skills: 'skills/index.json',
  thoughts: 'data/thoughts.json',
  pairs: 'data/pairs.json',
} as const;

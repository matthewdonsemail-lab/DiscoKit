// How much goes to SubQ: the life context, and the reply. (When a thread is compacted: prompt/compact.ts.)

// LIFE_PROMPT=full sends every line all 24 skills speak, and far more of your conversations,
// every turn (some 750,000 tokens). SubQ took over a minute to start answering that, so by
// default only those speaking bring their lines. Measured in research/engine/turn_time.md.
export const FULL_PROMPT = process.env.LIFE_PROMPT === 'full';
// Tokens of your conversations in the fixed prefix. (The thinking pass searches the rest.)
export const LIFE_TOKENS = Number(process.env.LIFE_CONTEXT_TOKENS ?? (FULL_PROMPT ? 300_000 : 40_000));
// Tokens of the game's scenes a turn may bring.
export const SCENE_TOKENS = FULL_PROMPT ? Infinity : 30_000;
// One voice deciding whether it comes back in (game/turn/floor.ts): its reasoning and its line.
export const FLOOR_TOKENS = 2500;
// The same for one that was given a job: it may be writing a file.
export const JOB_TOKENS = 16000;
export const REPLY_TOKENS = Number(process.env.LIFE_REPLY_TOKENS ?? 16000); // reasoning + the reply itself

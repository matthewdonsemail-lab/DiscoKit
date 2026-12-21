// The fixed prefix (prompt/prefix.ts), built once per run and kept in the game's state.
import { buildPrefix, type Prefix } from '../prompt/prefix.ts';
import { loadBeats } from '../cast/index.ts';
import { REPO_FILES } from '../constants/files.ts';
import { readJson } from '../utils/json.ts';
import type { GameContext } from './context.ts';
import type { SkillCards } from '../types/index.ts';

export function prefixOf(ctx: GameContext): Prefix {
  const s = ctx.init();
  if (!s.prefix) {
    const started = Date.now();
    s.cards = readJson<SkillCards>(ctx.file(REPO_FILES.cards)) ?? {};
    s.prefix = buildPrefix(s.cast, s.thoughts, loadBeats(ctx.gameDb, s.skills), s.cards);
    console.log(`[life] prefix: 24 skills' lines + ${s.prefix.conversations} of your conversations, ~${s.prefix.tokens.toLocaleString()} tokens (${Date.now() - started} ms)`);
  }
  return s.prefix;
}

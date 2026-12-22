// The fixed prefix (prompt/prefix.ts), built once per run and kept in the game's state.
import { buildPrefix, type Prefix } from '../prompt/prefix.ts';
import { loadBeats } from '../cast/index.ts';
import { gatherLife } from '../life/chunks.ts';
import { FULL_PROMPT } from '../constants/context.ts';
import { TOOLS_TEXT } from '../prompt/toolsText.ts';
import { REPO_FILES } from '../constants/files.ts';
import { readJson } from '../utils/json.ts';
import type { GameContext } from './context.ts';
import type { SkillCards } from '../types/index.ts';

export function prefixOf(ctx: GameContext): Prefix {
  const s = ctx.init();
  if (!s.prefix) {
    const started = Date.now();
    s.cards = readJson<SkillCards>(ctx.file(REPO_FILES.cards)) ?? {};
    s.prefix = buildPrefix(s.cast, s.thoughts, loadBeats(ctx.gameDb, s.skills), s.cards, { life: gatherLife(s.cast), toolsText: TOOLS_TEXT, whole: FULL_PROMPT });
    console.log(`[life] prefix: ${FULL_PROMPT ? "24 skills' lines + " : ''}${s.prefix.conversations} of your conversations, ~${s.prefix.tokens.toLocaleString()} tokens (${Date.now() - started} ms)`);
  }
  return s.prefix;
}

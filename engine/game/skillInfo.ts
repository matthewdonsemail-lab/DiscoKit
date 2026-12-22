// One skill, for its panel on the character page: what it does, where its level comes from,
// your messages behind it, and how it's done in the game so far.
import { rows } from '../utils/sqlite.ts';
import { readJson } from '../utils/json.ts';
import { REPO_FILES } from '../constants/files.ts';
import { skillRecord, type SkillRecord } from './outcomes.ts';
import type { CharacterApi, LevelParts } from './character.ts';
import type { GameContext } from './context.ts';
import type { SkillCards, SkillStat, Turn } from '../types/index.ts';

export interface SkillInfo {
  id: string;
  ability: string;
  triggers: string[];
  flaw: string;
  level: LevelParts;
  evidence: SkillStat['evidence'];
  record: SkillRecord;
}

export function skillInfo(ctx: GameContext, me: CharacterApi, id: string): SkillInfo | null {
  const { skills, stats, db } = ctx.init();
  if (!skills.some((s) => s.id === id)) return null;
  const card = (ctx.init().cards ?? readJson<SkillCards>(ctx.file(REPO_FILES.cards)))?.[id];
  type Row = { who: string; skillId: string | null; checkLabel: string | null; roll: string | null; text: string; at: string };
  const turns = rows<Row>(db.prepare("select who, skillId, checkLabel, roll, text, at from turns where skillId = ? or (who = 'You' and roll is not null) order by id"), id)
    .map((r): Turn => ({ who: r.who, id: r.skillId, check: r.roll ? JSON.parse(r.roll) : r.checkLabel, text: r.text, at: r.at }));
  const stat = stats?.skills?.[id];
  return { id, ability: card?.ability ?? '', triggers: (card?.triggers ?? []).slice(0, 3), flaw: card?.flaw ?? '', level: me.levelParts(id), evidence: (stat?.evidence ?? []).slice(0, 4), record: skillRecord(turns, id) };
}

// His next options from the reply: things he says, thinks or does, or checks with a skill and
// a difficulty. Errands are taken out (prompt/choices.ts).
import { ATTR_CLASS } from '../../constants/checks.ts';
import { NEVER_SAY } from '../../constants/patterns.ts';
import { difficultyOf } from '../checks.ts';
import { oddsFrom, withOdds, type Mark } from '../marks.ts';
import { nags } from '../../prompt/now.ts';
import { asWritten, withoutErrands } from '../../prompt/choices.ts';
import type { ReplyOption } from '../../subq/index.ts';
import type { Odd, Option, Skill } from '../../types/index.ts';

export interface OptionRules {
  marks?: Mark[]; // what he's done here, for the odds
  standing?: (id: string) => Odd | null; // how a skill feels about him, for its odds
  restful?: boolean; // he brought up sleep himself
  errands?: number; // how many may be a real step in his life
}

export function toOptions(raw: ReplyOption[], skills: Skill[], levelOf: (id: string) => number, { marks = [], standing = () => null, restful = false, errands = 0 }: OptionRules = {}): Option[] {
  const kept = raw
    .filter((o): o is ReplyOption & { text: string } => !!o?.text && !NEVER_SAY.test(o.text) && (restful || !nags(o.text)))
    .slice(0, 6);
  return withoutErrands(kept, errands)
    .slice(0, 5)
    .map((o) => {
      const skill = o.skill ? skills.find((s) => s.name.toLowerCase() === String(o.skill).toLowerCase()) : undefined;
      const felt = skill ? standing(skill.id) : null;
      const odds = skill ? [...(felt ? [felt] : []), ...oddsFrom(o.odds, marks)].slice(0, 3) : [];
      const [difficulty, target] = withOdds(difficultyOf(o.difficulty), odds);
      return skill ? { text: o.text, skill: skill.name, id: skill.id, cls: ATTR_CLASS[skill.attribute], difficulty, target, level: levelOf(skill.id), red: !!o.red, ...(odds.length ? { odds } : {}) } : { text: asWritten(o.text, o.as) };
    });
}

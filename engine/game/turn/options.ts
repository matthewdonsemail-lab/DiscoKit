// His next options from the reply: plain lines, or checks with a skill and a difficulty.
import { ATTR_CLASS } from '../../constants/checks.ts';
import { NEVER_SAY } from '../../constants/patterns.ts';
import { difficultyOf } from '../checks.ts';
import type { ReplyOption } from '../../subq/index.ts';
import type { Option, Skill } from '../../types/index.ts';

export function toOptions(raw: ReplyOption[], skills: Skill[], levelOf: (id: string) => number): Option[] {
  return raw
    .filter((o): o is ReplyOption & { text: string } => !!o?.text && !NEVER_SAY.test(o.text))
    .slice(0, 5)
    .map((o) => {
      const skill = o.skill ? skills.find((s) => s.name.toLowerCase() === String(o.skill).toLowerCase()) : undefined;
      const [difficulty, target] = difficultyOf(o.difficulty);
      return skill ? { text: o.text, skill: skill.name, id: skill.id, cls: ATTR_CLASS[skill.attribute], difficulty, target, level: levelOf(skill.id), red: !!o.red } : { text: o.text };
    });
}

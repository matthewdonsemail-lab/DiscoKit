// Who speaks this turn: Volition alone in a crisis or at the opening; the checked skill and
// two more after a check; otherwise 2 to 4 drawn. Plus, sometimes, a thought.
import { ATTR_CLASS } from '../../constants/checks.ts';
import { CRISIS } from '../../constants/patterns.ts';
import { draw } from '../ranking.ts';
import type { CharacterApi } from '../character.ts';
import type { Check, PlanSpeaker, Skill, SkillRank, SpeakerClass, Thought } from '../../types/index.ts';

export function chooseSpeakers(ranking: SkillRank[], me: CharacterApi, { message, opening, check }: { message: string | null; opening: boolean; check: Check | null }): SkillRank[] {
  const volition = () => [ranking.find((r) => r.id === 'volition')!];
  if (message && CRISIS.test(message)) return volition();
  if (opening) return volition();
  if (check) return [ranking.find((r) => r.id === check.id)!, ...draw(ranking, me).filter((r) => r.id !== check.id).slice(0, 2)];
  return draw(ranking, me);
}

// A skill's colour class on the page.
export const classOf = (skills: Skill[]) => (id: string): SpeakerClass | undefined => {
  const attribute = skills.find((s) => s.id === id)?.attribute;
  return attribute ? ATTR_CLASS[attribute] : undefined;
};

// The speakers as the page shows them, the thought last.
export const speakerList = (speakers: SkillRank[], thinking: Thought | null, clsOf: (id: string) => SpeakerClass | undefined): PlanSpeaker[] => [
  ...speakers.map((s) => ({ id: s.id, name: s.name, cls: clsOf(s.id) })),
  ...(thinking ? [{ id: `thought:${thinking.id}`, name: thinking.name, cls: 'thought' as const }] : []),
];

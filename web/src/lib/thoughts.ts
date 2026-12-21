// Helpers for showing thoughts: which skill an effect touches, and a thought's painting.
const SKILLS: Record<string, string> = {
  logic: 'logic', encyclopedia: 'encyclopedia', rhetoric: 'rhetoric', drama: 'drama', conceptualization: 'conceptualization',
  'visual calculus': 'visualcalculus', volition: 'volition', 'inland empire': 'inlandempire', empathy: 'empathy',
  authority: 'authority', 'esprit de corps': 'espritdecorps', 'espirit de corps': 'espritdecorps', suggestion: 'suggestion',
  endurance: 'endurance', 'pain threshold': 'painthreshold', 'physical instrument': 'physicalinstrument',
  electrochemistry: 'electrochemistry', shivers: 'shivers', 'half light': 'halflight', 'hand/eye coordination': 'handeyecoordination',
  perception: 'perception', 'reaction speed': 'reactionspeed', 'savoir faire': 'savoirfaire', interfacing: 'interfacing', composure: 'composure',
};

// The skill id an effect like "+1 Espirit de Corps" or "-1 Perception (Smell)" changes.
export function skillOfBonus(bonus: string): string | null {
  const m = /^[+-]\d+\s+(.+)$/.exec(bonus ?? '');
  if (!m) return null;
  return SKILLS[m[1].toLowerCase().replace(/\s*\(.*\)$/, '').trim()] ?? null;
}

// A thought's own painting from the game (the wiki's Category:Thought_images, kept in
// discoelysiumgame/data/thought-images, named by the game's thought id).
export const thoughtPicture = (id: string) => `/assets/data/thought-images/${id}.png`;

// The game's four attributes, and which one each skill belongs to.
export const ATTRS = ['int', 'psy', 'fys', 'mot'] as const;
export type Attr = (typeof ATTRS)[number];
export const ATTR_NAME: Record<Attr, string> = { int: 'Intellect', psy: 'Psyche', fys: 'Physique', mot: 'Motorics' };
const ATTR_OF: Record<string, Attr> = {
  logic: 'int', encyclopedia: 'int', rhetoric: 'int', drama: 'int', conceptualization: 'int', visualcalculus: 'int',
  volition: 'psy', inlandempire: 'psy', empathy: 'psy', authority: 'psy', espritdecorps: 'psy', suggestion: 'psy',
  endurance: 'fys', painthreshold: 'fys', physicalinstrument: 'fys', electrochemistry: 'fys', shivers: 'fys', halflight: 'fys',
  handeyecoordination: 'mot', perception: 'mot', reactionspeed: 'mot', savoirfaire: 'mot', interfacing: 'mot', composure: 'mot',
};

// A thought's type, from the game itself: the attribute its lasting bonuses (completion)
// feed most, else its research bonuses; null when it only has unique effects.
export function thoughtType(effects: { when: string; bonus: string }[]): Attr | null {
  for (const when of ['completion', 'research']) {
    const score: Partial<Record<Attr, number>> = {};
    for (const e of effects.filter((x) => x.when === when)) {
      const skill = skillOfBonus(e.bonus);
      const n = Number(/^([+-]\d+)/.exec(e.bonus)?.[1] ?? 0);
      if (skill && ATTR_OF[skill]) score[ATTR_OF[skill]] = (score[ATTR_OF[skill]] ?? 0) + n;
    }
    const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] > 0) return best[0] as Attr;
  }
  return null;
}

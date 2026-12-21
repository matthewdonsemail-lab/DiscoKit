// The 24 skills, as skills/index.json lists them (scripts/fetchSkills.ts writes it).
export type AttributeName = 'Intellect' | 'Psyche' | 'Physique' | 'Motorics';
// The short class the CSS and the story's tags use for an attribute.
export type AttributeClass = 'int' | 'psy' | 'fys' | 'mot';

export interface SkillEntry {
  id: string;
  name: string;
  attribute: AttributeName;
  tagline: string;
  coolFor: string;
  description: string;
  portrait: string; // file name inside skills/
  source: string; // its wiki page
}

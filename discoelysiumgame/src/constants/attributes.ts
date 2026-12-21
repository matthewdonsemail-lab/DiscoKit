import type { AttributeClass, AttributeName } from '../types/skills.ts';

// Each attribute's colour, as the game paints it.
export const ATTR_COLOR: Record<AttributeClass, string> = { psy: '#705cbb', fys: '#c6496B', int: '#6cc6ce', mot: '#E4b934' };

// The attribute's full name (skills/index.json) to its short class (CSS and the story's tags).
export const ATTR_CLASS: Record<AttributeName, AttributeClass> = { Intellect: 'int', Psyche: 'psy', Physique: 'fys', Motorics: 'mot' };

// Look up an attribute colour by any class string; undefined when it isn't one.
export const attrColor = (cls: string | undefined): string | undefined =>
  cls ? (ATTR_COLOR as Record<string, string | undefined>)[cls] : undefined;

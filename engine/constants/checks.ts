// Skill checks, as the game has them: the difficulties and their targets, and the attributes.
import type { AttrClass, Attribute, Difficulty } from '../types/index.ts';

export const DIFFICULTY: [Difficulty, number][] = [
  ['Trivial', 6],
  ['Easy', 8],
  ['Medium', 10],
  ['Challenging', 12],
  ['Formidable', 13],
  ['Legendary', 14],
  ['Heroic', 15],
];

export const ATTR_CLASS: Record<Attribute, AttrClass> = { Intellect: 'int', Psyche: 'psy', Physique: 'fys', Motorics: 'mot' };

// A thought's effect names an attribute in lower case ("+1 Psyche": every Psyche skill).
export const ATTRS: Record<string, Attribute> = { intellect: 'Intellect', psyche: 'Psyche', physique: 'Physique', fysique: 'Physique', motorics: 'Motorics' };

// A thought takes this many turns to internalize; the cabinet has this many slots.
export const INTERNALIZE_TURNS = 4;
export const CABINET_SLOTS = 12;

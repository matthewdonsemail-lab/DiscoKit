// Your character sheet, by the game's own rules (discoelysium.fandom.com/wiki/Skills):
//   - four attributes, 1 to 6, twelve points between them; every skill starts at its attribute
//   - one signature skill: +1, and every skill in its attribute can learn one point more
//   - a skill learns as many points as its attribute, never more; a point is a level gained,
//     and a level is 100 experience
//   - the Thought Cabinet opens with three slots; each one more costs a point, up to twelve,
//     and so does forgetting a thought
// Once you've started, the attributes and the signature are who you are. Pure: on a computer
// and in a browser.
import type { Attribute, Skill } from '../types/index.ts';

export const ATTRIBUTES: Attribute[] = ['Intellect', 'Psyche', 'Physique', 'Motorics'];
export const ATTRIBUTE_POINTS = 12;
export const ATTRIBUTE_MAX = 6;
export const FREE_SLOTS = 3;
export const ALL_SLOTS = 12;

// What you've made of yourself, as saved (data/character.json).
export interface Sheet {
  begun: boolean; // attributes and signature accepted
  attributes: Record<Attribute, number>;
  signature: string;
  learned: Record<string, number>;
  slots: number; // Thought Cabinet slots bought
  forgotten: number; // thoughts forgotten
}

type Placed = Pick<Skill, 'id' | 'attribute'>;

const attributeOfSignature = (sheet: Sheet, skills: Placed[]) => skills.find((s) => s.id === sheet.signature)?.attribute;

// How many of a skill's diamonds there are, and how many are filled (the signature's +1 fills one).
export const capOf = (sheet: Sheet, skill: Placed, skills: Placed[]): number => sheet.attributes[skill.attribute] + (attributeOfSignature(sheet, skills) === skill.attribute ? 1 : 0);
export const filledOf = (sheet: Sheet, id: string): number => (sheet.learned[id] ?? 0) + (sheet.signature === id ? 1 : 0);
// Its level before your thoughts' effects.
export const levelOn = (sheet: Sheet, skill: Placed): number => sheet.attributes[skill.attribute] + filledOf(sheet, skill.id);
export const slotsOf = (sheet: Sheet): number => Math.min(ALL_SLOTS, FREE_SLOTS + sheet.slots);

// Experience: small, so a level is an event. Something you say, a check you pass, a thought
// you internalize, a skill's passive check that comes off.
export const EXPERIENCE = { said: 5, passed: 10, thought: 30, passive: 1 };
export const LEVEL = 100;

export interface Progress {
  xp: number;
  into: number;
  next: number;
  earned: number;
  spent: number;
  available: number;
}

export function progressOf(sheet: Sheet, n: { said: number; passed: number; thought: number; passive: number }): Progress {
  const xp = n.said * EXPERIENCE.said + n.passed * EXPERIENCE.passed + n.thought * EXPERIENCE.thought + n.passive * EXPERIENCE.passive;
  const earned = Math.floor(xp / LEVEL);
  const spent = Object.values(sheet.learned).reduce((a, b) => a + b, 0) + sheet.slots + sheet.forgotten;
  return { xp, into: xp % LEVEL, next: LEVEL, earned, spent, available: earned - spent };
}

// Accepting who you start as: once, all twelve points placed. The sheet it makes, or why not.
export function begin(sheet: Sheet, attributes: Partial<Record<Attribute, number>>, signature: string, skills: Placed[]): Sheet | string {
  if (sheet.begun) return "You've already started: attributes and signature stay as they are";
  const values = ATTRIBUTES.map((a) => Number(attributes?.[a]));
  if (values.some((v) => !Number.isInteger(v) || v < 1 || v > ATTRIBUTE_MAX)) return `Each attribute is 1 to ${ATTRIBUTE_MAX}`;
  if (values.reduce((a, b) => a + b, 0) !== ATTRIBUTE_POINTS) return 'Place every attribute point first';
  if (!skills.some((s) => s.id === signature)) return 'Pick a signature skill first';
  return { ...sheet, begun: true, attributes: Object.fromEntries(ATTRIBUTES.map((a, i) => [a, values[i]])) as Sheet['attributes'], signature };
}

// Points put into skills, all at once, as you accept them: all of them or none.
export function learn(sheet: Sheet, more: Record<string, number>, available: number, skills: Placed[]): Sheet | string {
  if (!sheet.begun) return 'Set who you start as first';
  const learned = { ...sheet.learned };
  let cost = 0;
  for (const [id, n] of Object.entries(more ?? {})) {
    const skill = skills.find((s) => s.id === id);
    if (!skill || !Number.isInteger(n) || n < 0) return 'No such skill';
    if (!n) continue;
    if (filledOf(sheet, id) + n > capOf(sheet, skill, skills)) return `It can't learn more: ${skill.attribute} sets how far it goes`;
    learned[id] = (learned[id] ?? 0) + n;
    cost += n;
  }
  if (cost > available) return 'Not enough skill points';
  return { ...sheet, learned };
}

export function buySlot(sheet: Sheet, available: number): Sheet | string {
  if (slotsOf(sheet) >= ALL_SLOTS) return 'Every slot is open';
  if (available < 1) return 'No skill point to spend on a slot';
  return { ...sheet, slots: sheet.slots + 1 };
}

// Twelve points shared out by how strongly your own messages lean each way (a score per
// attribute, any scale): three each, moved towards where you lean.
export function shareOut(scores: Record<Attribute, number>): Record<Attribute, number> {
  const mean = ATTRIBUTES.reduce((n, a) => n + scores[a], 0) / ATTRIBUTES.length;
  const sd = Math.sqrt(ATTRIBUTES.reduce((n, a) => n + (scores[a] - mean) ** 2, 0) / ATTRIBUTES.length) || 1;
  const want = ATTRIBUTES.map((a) => ({ a, x: Math.max(1, Math.min(ATTRIBUTE_MAX, 3 + ((scores[a] - mean) / sd) * 1.5)) }));
  const out = Object.fromEntries(want.map(({ a, x }) => [a, Math.round(x)])) as Record<Attribute, number>;
  for (;;) {
    const off = ATTRIBUTE_POINTS - ATTRIBUTES.reduce((n, a) => n + out[a], 0);
    if (!off) return out;
    const by = Math.sign(off);
    const pick = want.filter(({ a }) => out[a] + by >= 1 && out[a] + by <= ATTRIBUTE_MAX).sort((p, q) => by * (q.x - out[q.a] - (p.x - out[p.a])))[0];
    out[pick.a] += by;
  }
}

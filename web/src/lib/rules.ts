// The game's numbers and colours.
export const ATTR_COLOR: Record<string, string> = { psy: '#705cbb', fys: '#c6496B', int: '#6cc6ce', mot: '#E4b934', thought: '#cfe8e2' };

// Chance of 2d6 + your level reaching the target (double 6 always wins, double 1 always loses).
export function chance(target: number, level = 3) {
  let hit = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === 12 || (a + b !== 2 && a + b + level >= target)) hit++;
  return Math.round((hit / 36) * 100);
}

export const oddsWord = (p: number) =>
  p >= 97 ? 'Certain' : p >= 80 ? 'Very likely' : p >= 60 ? 'Likely' : p >= 41 ? 'Even' : p >= 20 ? 'Unlikely' : p > 3 ? 'Very unlikely' : 'Impossible';

// Which of a die's 3×3 cells hold a pip.
export const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

// How long a line stays up with no voice: long enough to read it.
export const readTime = (text: string) => Math.min(6500, Math.max(1600, 900 + String(text).length * 30));

export const portrait = (id: string) => `/assets/skills/${id}.png`;

// The check rules: 2d6 + your level against a target.

// Chance (whole percent) of 2d6 + your level reaching the target (double 6 always wins, double 1 always loses).
export const chance = (target: number, level = 3): number => {
  let hit = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === 12 || (a + b !== 2 && a + b + level >= target)) hit++;
  return Math.round((hit / 36) * 100);
};

// The game's word for a chance.
export const oddsWord = (p: number): string =>
  p >= 97 ? 'Certain' : p >= 80 ? 'Very likely' : p >= 60 ? 'Likely' : p >= 41 ? 'Even' : p >= 20 ? 'Unlikely' : p > 3 ? 'Very unlikely' : 'Impossible';

// How long to hold a line with no voice so it can be read (ms).
export const readTime = (text: unknown): number => Math.min(6500, Math.max(1600, 900 + String(text).length * 30));

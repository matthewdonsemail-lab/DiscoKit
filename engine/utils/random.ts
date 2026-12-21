// Dice and random picks.

export const d6 = (): number => 1 + Math.floor(Math.random() * 6);

export const pickOne = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

// Rescales a map's values onto 0..1 (lowest to highest).
export function spread(m: Map<string, number>): (x: number) => number {
  const v = [...m.values()];
  const lo = Math.min(...v), hi = Math.max(...v);
  return (x) => (hi > lo ? (x - lo) / (hi - lo) : 0);
}

export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

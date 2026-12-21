// Hermite smoothstep, as in GLSL: 0 below a, 1 above b, eased between.
export function smoothstep(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

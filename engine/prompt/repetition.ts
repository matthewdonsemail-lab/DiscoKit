// Keeping a long thread from repeating itself: the phrases (3 to 5 words) and words used
// again and again in recent lines, to tell the writer to avoid.
import { STOP } from '../utils/text.ts';

export function overused(lines: string[]): { phrases: string[]; tics: string[] } {
  const grams = new Map<string, number>();
  const wordsUsed = new Map<string, number>();
  for (const line of lines) {
    const w = String(line).toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean);
    const seen = new Set<string>();
    for (let n = 3; n <= 5; n++) for (let i = 0; i + n <= w.length; i++) {
      const g = w.slice(i, i + n).join(' ');
      if (seen.has(g) || /^(the|a|and|to|of|in|it|is|you|that|i|he)\b.*\b(the|a|and|to|of|in|it|is)$/.test(g)) continue;
      seen.add(g);
      grams.set(g, (grams.get(g) ?? 0) + 1);
    }
    for (const x of new Set(w)) if (x.length > 2 && !STOP.has(x)) wordsUsed.set(x, (wordsUsed.get(x) ?? 0) + 1);
  }
  const phrases = [...grams].filter(([g, n]) => n >= 2 && g.split(' ').some((x) => x.length > 3 && !STOP.has(x))).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  const kept: string[] = [];
  for (const [g] of phrases) if (!kept.some((k) => k.includes(g) || g.includes(k))) kept.push(g);
  const tics = [...wordsUsed].filter(([, n]) => n >= Math.max(3, lines.length * 0.1)).sort((a, b) => b[1] - a[1]).map(([x]) => x);
  return { phrases: kept.slice(0, 18), tics: tics.slice(0, 12) };
}

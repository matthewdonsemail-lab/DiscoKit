// The repeat check: what a line says again. A voice that restates something already said in the
// same round -- or opens the way it always opens -- is caught here, by the words, and the catch
// is written down. The line is never quietly dropped: a repeat that is deleted can't be audited.
import { STOP } from '../utils/text.ts';

const words = (line: string) => String(line).toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean);

// The 4-word runs of a line, minus the ones made only of stop words ("and then it was").
const RUN = 4;
function runs(line: string): string[] {
  const w = words(line);
  const out: string[] = [];
  for (let i = 0; i + RUN <= w.length; i++) {
    const r = w.slice(i, i + RUN);
    if (r.some((x) => x.length > 3 && !STOP.has(x))) out.push(r.join(' '));
  }
  return out;
}

// The longest run two lines share, or ''.
function shared(a: string, b: string): string {
  const mine = new Set(runs(a));
  return runs(b).filter((r) => mine.has(r)).sort((x, y) => y.length - x.length)[0] ?? '';
}

// What this line says again from the lines already said: the phrase, and the line it came from.
export function repeats(line: string, said: string[]): { phrase: string; said: string }[] {
  const out: { phrase: string; said: string }[] = [];
  for (const earlier of said) {
    const phrase = shared(line, earlier);
    if (phrase && !out.some((o) => o.phrase === phrase)) out.push({ phrase, said: earlier });
  }
  return out;
}

// The opening words, which give a voice away before it has said anything: "Says who" three times.
export function sameOpening(line: string, said: string[], n = 3): string | null {
  const mine = words(line).slice(0, n).join(' ');
  if (words(line).length < n) return null;
  const hit = said.find((s) => words(s).slice(0, n).join(' ') === mine);
  return hit ? mine : null;
}

// The round in one number: how many of its lines said something already said.
export function repeatedLines(lines: string[]): number {
  return lines.filter((line, i) => repeats(line, lines.slice(0, i)).length > 0).length;
}

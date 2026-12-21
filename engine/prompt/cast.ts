// Who speaks, chosen by the thinking pass once it has worked out what's going on, not from
// his words alone. The ranking (by meaning, or by words on the web) only makes a shortlist:
// the closest skills plus the ones drawn by chance, his skill levels and his weights, so a
// skill he's built up still gets in. The plan names who speaks, in the order they come in,
// and which thought (if any) speaks after them. Pure: on a computer and in a browser.
import type { SkillCards, SkillRank, Thought } from '../types/index.ts';

export interface CastChoice {
  speakers: SkillRank[];
  thought: Thought | null;
}

// The closest six, the drawn ones and any that must speak, up to nine, closest first.
export function shortlist(ranking: SkillRank[], drawn: SkillRank[], forced: SkillRank[] = [], n = 9): SkillRank[] {
  const seen = new Set<string>();
  const out: SkillRank[] = [];
  for (const r of [...forced, ...ranking.slice(0, 6), ...drawn]) {
    if (!r || seen.has(r.id) || out.length >= n) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out;
}

// What the thinking pass is asked: who could speak, who must, and the thoughts that could.
export function castAsk(candidates: SkillRank[], cards: SkillCards | null | undefined, forced: SkillRank[], thoughts: Thought[]): string {
  const skills = candidates.map((c) => `- ${c.name}${cards?.[c.id]?.ability ? ` (${cards[c.id].ability})` : ''}`).join('\n');
  const must = forced.length ? `\n${forced.map((f) => f.name).join(' and ')} speaks first: he just rolled it.` : '';
  const thoughtList = thoughts.length
    ? `\n\nTHOUGHTS that could speak after the skills (his Thought Cabinet's, and ones he might pick up):\n${thoughts.map((t) => `- ${t.name}: ${t.problem}`).join('\n')}\nUnder THE THOUGHT, name one only if it truly bears on this moment (most turns it's none); otherwise write none.`
    : '';
  return `WHO COULD SPEAK this turn. Choose once you've worked out what's going on, not from his words alone:\n${skills}${must}\nUnder WHO SPEAKS, name 2 to 4 of them, comma-separated, in the order they come in: the one who'd notice first, then who answers it. Pick the ones this moment actually calls for.${thoughtList}`;
}

// The text under one of the plan's headings, up to the next heading.
export function sectionOf(plan: string, head: string): string {
  const lines = plan.replace(/\*\*/g, '').split('\n');
  const start = lines.findIndex((l) => new RegExp(`^\\s*#*\\s*${head}\\s*:`, 'i').test(l));
  if (start < 0) return '';
  const out = [lines[start].replace(new RegExp(`^\\s*#*\\s*${head}\\s*:\\s*`, 'i'), '')];
  for (const l of lines.slice(start + 1)) {
    if (/^\s*#*\s*[A-Z][A-Z' ]{3,40}:/.test(l)) break;
    out.push(l);
  }
  return out.join('\n').trim();
}

// Who the plan chose, in its order, the ones that must speak first; null if it named none.
export function parseCast(plan: string, candidates: SkillRank[], forced: SkillRank[], thoughts: Thought[]): CastChoice | null {
  const named = sectionOf(plan, 'WHO SPEAKS').toLowerCase();
  const found = candidates
    .map((c) => ({ c, at: named.indexOf(c.name.toLowerCase()) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.c);
  const speakers = [...forced, ...found.filter((c) => !forced.some((f) => f.id === c.id))].slice(0, 4);
  if (!found.length && !forced.length) return null;
  const t = sectionOf(plan, 'THE THOUGHT').toLowerCase();
  const thought = t && !/^none\b/.test(t) ? (thoughts.find((x) => t.includes(x.name.toLowerCase())) ?? null) : null;
  return { speakers, thought };
}

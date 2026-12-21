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

// How many lines each skill has said lately (its id -> count), from the thread's last lines.
export function recentVoices(turns: { who: string; id?: string | null }[], lines = 24): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of turns.filter((x) => x.who !== 'You' && x.who !== 'Thought' && x.id && !x.id.startsWith('thought:')).slice(-lines)) out.set(t.id!, (out.get(t.id!) ?? 0) + 1);
  return out;
}

// The shortlist, up to ten: any that must speak; the three closest; three more, scored down
// for every line they've said lately, so the same few don't win every turn; two that haven't
// spoken at all lately, the ones that fit best of those, so every voice gets heard; the drawn.
export function shortlist(ranking: SkillRank[], drawn: SkillRank[], forced: SkillRank[] = [], recent: Map<string, number> = new Map(), n = 10): SkillRank[] {
  const seen = new Set<string>();
  const out: SkillRank[] = [];
  const add = (r?: SkillRank) => {
    if (!r || seen.has(r.id) || out.length >= n) return;
    seen.add(r.id);
    out.push(r);
  };
  forced.forEach(add);
  // The three closest stay, whoever they are; then the next closest, scored down gently for
  // each line lately; then two that haven't spoken; then the drawn ones.
  ranking.slice(0, 3).forEach(add);
  const fresh = ranking.filter((r) => !recent.get(r.id) && !seen.has(r.id)).slice(0, 2);
  const close = ranking.slice(3).sort((a, b) => b.score * 0.75 ** (recent.get(b.id) ?? 0) - a.score * 0.75 ** (recent.get(a.id) ?? 0));
  close.slice(0, 3).forEach(add);
  fresh.forEach(add);
  drawn.forEach(add);
  close.slice(3).forEach(add);
  return out;
}

// What the thinking pass is asked: who could speak, who must, and the thoughts that could.
export function castAsk(candidates: SkillRank[], cards: SkillCards | null | undefined, forced: SkillRank[], thoughts: Thought[], recent: Map<string, number> = new Map()): string {
  const lately = (id: string) => { const k = recent.get(id) ?? 0; return k ? ` [${k} ${k === 1 ? 'line' : 'lines'} lately]` : ' [hasn\'t spoken lately]'; };
  const skills = candidates.map((c) => `- ${c.name}${cards?.[c.id]?.ability ? ` (${cards[c.id].ability})` : ''}${lately(c.id)}`).join('\n');
  const must = forced.length ? `\n${forced.map((f) => f.name).join(' and ')} speaks first: he just rolled it.` : '';
  const thoughtList = thoughts.length
    ? `\n\nTHOUGHTS that could speak after the skills (his Thought Cabinet's, and ones he might pick up):\n${thoughts.map((t) => `- ${t.name}: ${t.problem}`).join('\n')}\nUnder THE THOUGHT, name one only if it truly bears on this moment (most turns it's none); otherwise write none.`
    : '';
  return `WHO COULD SPEAK this turn. Choose once you've worked out what's going on, not from his words alone:\n${skills}${must}\nUnder WHO SPEAKS, name 2 to 4 of them, comma-separated, in the order they come in: the one who'd notice first, then who answers it. Pick the ones this moment actually calls for, and keep the cast moving: at least one that hasn't spoken lately, and at most two of the ones that have said the most. The body and the street have voices too (Half Light, Shivers, Pain Threshold, Physical Instrument, Endurance, Electrochemistry, Hand/Eye Coordination, Reaction Speed): when one of them is on the list and has an angle, let it in.${thoughtList}`;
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

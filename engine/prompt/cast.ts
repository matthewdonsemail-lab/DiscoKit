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

// His own say over the voices: each skill's level (1 to 6, from his messages or set on the
// character page) and his weight for it (0 to 3: 0 never speaks, 1 as is, 3 he wants it a lot).
export interface Tuning {
  level(id: string): number;
  weight(id: string): number;
}
const NEUTRAL: Tuning = { level: () => 3, weight: () => 1 };

// The shortlist, up to ten: any that must speak; the closest fit; the two he has turned up most (weight 2 or
// more) that fit; the closest, each scored by fit times his weight and down for every line
// it's said lately, so the same few don't win every turn; two that haven't spoken lately; the
// drawn ones. A skill he has weighted 0 never makes it.
export function shortlist(ranking: SkillRank[], drawn: SkillRank[], forced: SkillRank[] = [], recent: Map<string, number> = new Map(), tune: Tuning = NEUTRAL, n = 10): SkillRank[] {
  const seen = new Set<string>();
  const out: SkillRank[] = [];
  const add = (r?: SkillRank) => {
    if (!r || seen.has(r.id) || out.length >= n) return;
    seen.add(r.id);
    out.push(r);
  };
  forced.forEach(add);
  const open = ranking.filter((r) => tune.weight(r.id) > 0);
  const value = (r: SkillRank) => r.score * (0.4 + 0.6 * tune.weight(r.id)) * 0.75 ** (recent.get(r.id) ?? 0);
  // The one that fits this moment best, whatever its weight (unless he's set it to 0).
  add(open[0]);
  // The ones he's turned up, by how well they fit.
  open.filter((r) => tune.weight(r.id) >= 2).slice(0, 2).forEach(add);
  // Then the best by fit times weight, scored down for talking lately.
  const best = [...open].sort((a, b) => value(b) - value(a));
  best.slice(0, 4).forEach(add);
  // Two that haven't spoken lately, the best of those.
  best.filter((r) => !recent.get(r.id) && !seen.has(r.id)).slice(0, 2).forEach(add);
  drawn.filter((r) => tune.weight(r.id) > 0).forEach(add);
  best.forEach(add);
  return out;
}

// What the thinking pass is asked: who could speak, who must, and the thoughts that could.
export function castAsk(candidates: SkillRank[], cards: SkillCards | null | undefined, forced: SkillRank[], thoughts: Thought[], recent: Map<string, number> = new Map(), tune: Tuning = NEUTRAL): string {
  const lately = (id: string) => { const k = recent.get(id) ?? 0; return k ? `${k} ${k === 1 ? 'line' : 'lines'} lately` : "hasn't spoken lately"; };
  const wants = (id: string) => { const w = tune.weight(id); return w >= 2 ? `he wants to hear it (weight ${w})` : w < 1 ? `he's turned it down (weight ${w})` : ''; };
  const skills = candidates.map((c) => `- ${c.name}${cards?.[c.id]?.ability ? ` (${cards[c.id].ability})` : ''} [level ${tune.level(c.id)}; ${[wants(c.id), lately(c.id)].filter(Boolean).join('; ')}]`).join('\n');
  const must = forced.length ? `\n${forced[0].name} speaks first: he just rolled it.${forced[1] ? ` ${forced[1].name} must speak after it, and steady him: that failure took the last he had.` : ''}` : '';
  const thoughtList = thoughts.length
    ? `\n\nTHOUGHTS that could speak after the skills (his Thought Cabinet's, and ones he might pick up):\n${thoughts.map((t) => `- ${t.name}: ${t.problem}`).join('\n')}\nUnder THE THOUGHT, name one only if it truly bears on this moment (most turns it's none); otherwise write none.`
    : '';
  return `WHO COULD SPEAK this turn. Choose once you've worked out what's going on, not from his words alone:\n${skills}${must}\nUnder WHO SPEAKS, name 2 to 4 of them, comma-separated, in the order they come in: the one who'd notice first, then who answers it. Pick the ones this moment actually calls for, and weigh what he's told you: favour the ones he wants to hear, go light on the ones he's turned down, and let a high-level skill lead where it has an angle. Keep the cast moving: at least one that hasn't spoken lately, and at most two of the ones that have said the most. The body and the street have voices too (Half Light, Shivers, Pain Threshold, Physical Instrument, Endurance, Electrochemistry, Hand/Eye Coordination, Reaction Speed): when one of them is on the list and has an angle, let it in.${thoughtList}`;
}

// The plan's headings (prompt/plan.ts). Only these end a section: a belief, a situation or a
// self is named in capitals too, often alone on its line.
const HEADINGS = new Set(["WHAT HE'S REALLY ASKING", "WHAT'S TRUE", 'THE WORK', 'STILL OWED', 'THE ANSWER', 'WHAT WOULD HELP', 'THE TASK', "WHAT'S SETTLED", "WHO HE'S BEING", 'SIDED WITH', 'SHUT DOWN', 'THE SITUATION', 'THE TONE', "WHAT'S FUNNY", 'THE POLITICS', 'WHO SPEAKS', 'THE CASES', 'THE JOBS', 'THE THOUGHT', 'THE BEAT', 'THE EXCHANGE', 'SCENES FROM THE GAME']);

// The text under one of the plan's headings, up to the next heading. bold: with its bold kept.
export function sectionOf(plan: string, head: string, bold = false): string {
  const lines = plan.replace(bold ? /^([\s#]*)\*\*([A-Z][A-Z' ’]{3,40}:?)\*\*/gm : /\*\*/g, bold ? '$1$2' : '').replace(/’/g, "'").split(/\r?\n/);
  // "HEAD: text", or the heading alone on its line, with or without its colon.
  const at = new RegExp(`^\\s*#*\\s*${head}\\s*(?::\\s*|$)`, 'i');
  const start = lines.findIndex((l) => at.test(l));
  if (start < 0) return '';
  const out = [lines[start].replace(at, '')];
  for (const l of lines.slice(start + 1)) {
    if (HEADINGS.has(/^\s*#*\s*([A-Z][A-Z' ]{3,40}?)\s*(?::|$)/.exec(l)?.[1] ?? '')) break;
    out.push(l);
  }
  return out.join('\n').trim();
}

// The plan with one section's text put in place of what was there (added at the end if it had none).
export function withSection(plan: string, head: string, text: string): string {
  const lines = plan.split(/\r?\n/);
  const at = lines.findIndex((l) => new RegExp(`^[\\s#*]*${head}\\s*[*]*\\s*(?::|$)`, 'i').test(l));
  if (at < 0) return `${plan}\n${head}:\n${text}`;
  const next = lines.findIndex((l, i) => i > at && HEADINGS.has(/^\s*#*\s*([A-Z][A-Z' ]{3,40}?)\s*(?::|$)/.exec(l.replace(/\*\*/g, '').replace(/’/g, "'"))?.[1] ?? ''));
  return [...lines.slice(0, at), `${head}:`, text, '', ...(next < 0 ? [] : lines.slice(next))].join('\n').trimEnd();
}

// Who the plan chose, in its order, the ones that must speak first; null if it named none.
export function parseCast(plan: string, candidates: SkillRank[], forced: SkillRank[], thoughts: Thought[]): CastChoice | null {
  // Named, or, when the plan went straight to the exchange, the ones who speak in it.
  const inExchange = () => [...plan.replace(/\*\*/g, '').matchAll(/^\s*[-*]?\s*([A-Za-z/ -]{4,24}?) to [^:\n]{2,40}:/gm)].map((m) => m[1]).join(', ');
  const named = (sectionOf(plan, 'WHO SPEAKS') || inExchange()).toLowerCase();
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

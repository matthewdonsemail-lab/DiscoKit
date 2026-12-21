// Who speaks: the skills and thoughts ranked for what was said (by meaning for the most
// part, words for the rest), and the turn's speakers drawn from them.
import { bm25 } from '../utils/bm25.ts';
import { spread } from '../utils/random.ts';
import { words } from '../utils/text.ts';
import { discoveredIn } from '../thoughts/discovered.ts';
import type { CharacterApi } from './character.ts';
import type { GameContext } from './context.ts';
import type { Meaning } from './meaning.ts';
import type { SkillRank, ThoughtRank } from '../types/index.ts';

export function rank(ctx: GameContext, text: string, meaning: Meaning | null = null): SkillRank[] {
  const { skills, cast } = ctx.init();
  const q = words(text);
  return skills
    .map((s) => {
      const top = [...cast.get(s.id)!.score(q)].sort((a, b) => b - a).slice(0, 5);
      return { id: s.id, name: s.name, words: top.reduce((a, b) => a + b, 0) / 5 };
    })
    .map((r, _, all) => {
      // By meaning (MiniLM) for the most part, words for the rest, both on a 0..1 scale.
      const wTop = Math.max(0.001, ...all.map((x) => x.words));
      const m = meaning ? spread(meaning.skill)(meaning.skill.get(r.id) ?? 0) : 0;
      return { ...r, score: meaning ? 0.7 * m + 0.3 * (r.words / wTop) : r.words / wTop };
    })
    .sort((a, b) => b.score - a.score);
}

// The thoughts in play: the ones you hold, and the ones your messages turned up
// (data/thoughts-discovered.json, scripts/pairThoughts.py). Each is weighed against what
// you said the way the skills are, over its own text, its lines in the game and the
// messages of yours it was found in; the closest one speaks after the skills.
export function rankThoughts(ctx: GameContext, me: CharacterApi, held: Set<string>, text: string, recent = new Map<string, number>(), meaning: Meaning | null = null): ThoughtRank[] {
  const { thoughts } = ctx.init();
  const found = discoveredIn(ctx.repo);
  const docs = thoughts.map((t) => words([t.name, t.problem, t.solution, ...(t.lines ?? []).map((l) => l.text), ...(found[t.id]?.evidence ?? []).map((e) => e.text)].join(' ')));
  const raw = bm25(docs)(words(text));
  const wTop = Math.max(0.001, ...raw);
  const mNorm = meaning ? spread(meaning.thought) : null;
  // By meaning for the most part, words for the rest, 0..1.
  const scores = thoughts.map((t, i) => (meaning && mNorm ? 0.65 * mNorm(meaning.thought.get(t.id) ?? 0) + 0.35 * (raw[i] / wTop) : raw[i] / wTop));
  return thoughts
    // Every thought in the game; the ones your messages turned up (or you hold) count for more.
    .map((t, i) => ({ t, id: t.id, name: t.name, score: scores[i] * (held.has(t.id) || found[t.id]?.discovered ? 1.4 : 1), held: held.has(t.id), evidence: found[t.id]?.evidence ?? [] }))
    .map((r) => ({ ...r, recent: recent.get(r.id) ?? 0, weight: me.weightOf('thoughts', r.id) }))
    .sort((a, b) => b.score - a.score);
}

// Higher-ranked for what you said, and your stronger skills, speak more often.
// The top 8 most often; the rest now and then; each times how much you want to hear it.
export function draw(ranking: SkillRank[], me: CharacterApi): SkillRank[] {
  const pool = ranking
    .map((r, i) => ({ r, w: (i < 8 ? 8 - i : 0.6) * (0.5 + Math.random()) * (0.55 + me.levelOf(r.id) * 0.15) * me.weightOf('skills', r.id) }))
    .filter((p) => p.w > 0);
  const n = 2 + Math.floor(Math.random() * 3); // 2 to 4 voices a turn
  const out: SkillRank[] = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, p) => s + p.w, 0);
    let pick = Math.random() * total;
    const i = pool.findIndex((p) => (pick -= p.w) <= 0);
    out.push(pool.splice(i < 0 ? 0 : i, 1)[0].r);
  }
  return out;
}

// Which thought speaks: drawn, not simply the closest. Each one that matched what you said
// (or that you've boosted) has a chance: closer is likelier, one that spoke lately much
// less so, and your weight multiplies it; 0 never speaks. About one turn in three, more if
// it fits what he said very well.
export function drawThought(thoughtRanking: ThoughtRank[]): ThoughtRank | null {
  const top = Math.max(0.01, ...thoughtRanking.map((r) => r.score));
  const chances = thoughtRanking
    // One that matched nothing still has a small chance, so all 53 come up over time.
    .map((r) => ({ r, w: (r.score > 0.45 ? 0.35 + r.score / top : 0.04) * 0.25 ** r.recent * r.weight * (0.6 + Math.random() * 0.8) }))
    .filter((c) => c.w > 0);
  let roll = Math.random() * chances.reduce((n, c) => n + c.w, 0);
  const drawn = chances.find((c) => (roll -= c.w) <= 0)?.r ?? null;
  return drawn && Math.random() < (drawn.score > top * 0.8 ? 0.5 : 0.33) ? drawn : null;
}

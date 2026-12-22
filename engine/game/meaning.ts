// Meaning, with the local MiniLM model (embed/): what was said, matched against every
// skill's game lines, every thought and the cards' situations; and how much is at stake.
import { embed, indexOf, type EmbeddingIndex } from '../embed/index.ts';
import { STAKES_HIGH, STAKES_LOW } from '../constants/stakes.ts';
import { REPO_FILES } from '../constants/files.ts';
import { readJson } from '../utils/json.ts';
import { clamp } from '../utils/random.ts';
import type { GameContext } from './context.ts';
import type { SkillCards } from '../types/index.ts';
import { loadScenes } from '../cast/scenes.ts';
import { sceneText, type Scene } from '../prompt/scenes.ts';
import { loadRuns } from '../cast/runs.ts';
import { runText, type Run } from '../prompt/runs.ts';
import { closest, situationLines } from '../prompt/situations.ts';
import type { Situation } from '../constants/situations.ts';

// What was said, by meaning: each skill's and thought's closeness, and the lines themselves.
export interface Meaning {
  skill: Map<string, number>;
  thought: Map<string, number>;
  // A speaker's real lines closest to this moment.
  linesFor(id: string, n?: number): string[];
  thoughtLinesFor(id: string, n?: number): string[];
}

interface Indexes {
  skillLines: { id: string; text: string }[];
  thoughtLines: { id: string; text: string; who?: string }[];
  triggerLines: { id: string; text: string }[];
  skills: EmbeddingIndex;
  thoughts: EmbeddingIndex;
  triggers: EmbeddingIndex | null;
}

export interface MeaningApi {
  meaningOf(text: string): Promise<Meaning | null>;
  stakesOf(text: string): Promise<number>;
  // The game's scenes closest to this moment, one per conversation (empty without the model).
  scenesFor(text: string, n?: number): Promise<Scene[]>;
  // The kinds of moment in the game closest to this one (constants/situations.ts).
  situationsFor(text: string, n?: number): Promise<Situation[]>;
  // The game's runs of skills talking to each other closest to this moment, and one long one.
  runsFor(text: string, n?: number): Promise<Run[]>;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function createMeaning(ctx: GameContext): MeaningApi {
  // Every skill's game lines and every thought (its text and its lines), embedded once.
  let meaningIdx: Promise<Indexes> | null = null;
  function meaningIndexes(): Promise<Indexes> {
    const building = (meaningIdx ??= (async () => {
      const { skills, cast, thoughts } = ctx.init();
      const skillLines = skills.flatMap((s) => cast.get(s.id)!.lines.map((l) => ({ id: s.id, text: l.text })));
      const thoughtLines = thoughts.flatMap((t) => [{ id: t.id, text: `${t.name}. ${t.problem}` }, ...(t.lines ?? []).map((l) => ({ id: t.id, text: l.text, who: l.who }))]);
      // Each card's "speaks up when" situations, if the cards are built.
      const cards = readJson<SkillCards>(ctx.file(REPO_FILES.cards)) ?? {};
      const triggerLines = Object.entries(cards).flatMap(([id, c]) => (c.triggers ?? []).map((t) => ({ id, text: t })));
      return {
        skillLines,
        thoughtLines,
        triggerLines,
        skills: await indexOf(ctx.repo, 'skills', skillLines.map((x) => x.text)),
        thoughts: await indexOf(ctx.repo, 'thoughts', thoughtLines.map((x) => x.text)),
        triggers: triggerLines.length ? await indexOf(ctx.repo, 'triggers', triggerLines.map((x) => x.text)) : null,
      };
    })());
    building.catch((e) => {
      console.error('[life] meaning index failed, word matching only:', message(e));
      meaningIdx = null;
    });
    return building;
  }

  // Each skill's 5 closest lines averaged, each thought's best match, and the lines
  // themselves, for the speakers' examples. null if the model isn't there.
  async function meaningOf(text: string): Promise<Meaning | null> {
    try {
      const idx = await meaningIndexes();
      const q = await embed([text]);
      const ss = idx.skills.scores(q);
      const ts = idx.thoughts.scores(q);
      const bySkill = new Map<string, number[]>();
      idx.skillLines.forEach((l, i) => (bySkill.get(l.id) ?? bySkill.set(l.id, []).get(l.id)!).push(i));
      const fromLines = new Map([...bySkill].map(([id, is]) => [id, is.map((i) => ss[i]).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0) / 5]));
      // With cards: half how its lines match, half how its situations match (its best one).
      let skill = fromLines;
      if (idx.triggers) {
        const tr = idx.triggers.scores(q);
        const best = new Map<string, number>();
        idx.triggerLines.forEach((l, i) => best.set(l.id, Math.max(best.get(l.id) ?? -1, tr[i])));
        skill = new Map([...fromLines].map(([id, v]) => [id, best.has(id) ? 0.5 * v + 0.5 * best.get(id)! : v]));
      }
      const thought = new Map<string, number>();
      idx.thoughtLines.forEach((l, i) => thought.set(l.id, Math.max(thought.get(l.id) ?? -1, ts[i])));
      const linesFor = (id: string, n = 6) => (bySkill.get(id) ?? []).sort((a, b) => ss[b] - ss[a]).slice(0, n).map((i) => idx.skillLines[i].text);
      const thoughtLinesFor = (id: string, n = 4) => idx.thoughtLines.map((l, i) => ({ l, s: ts[i] })).filter((x) => x.l.id === id && x.l.who).sort((a, b) => b.s - a.s).slice(0, n).map((x) => `${x.l.who}: ${x.l.text}`);
      return { skill, thought, linesFor, thoughtLinesFor };
    } catch (e) {
      console.error('[life] meaning failed, word matching only:', message(e));
      return null;
    }
  }

  // How much is at stake in what he said (0 to 1), by meaning: close to the high-stakes
  // moments, or to small talk. It sets how hard the skills' passive checks are this turn.
  let stakesIdx: Promise<[EmbeddingIndex, EmbeddingIndex]> | null = null;
  async function stakesOf(text: string): Promise<number> {
    try {
      stakesIdx ??= Promise.all([indexOf(ctx.repo, 'stakes-high', STAKES_HIGH), indexOf(ctx.repo, 'stakes-low', STAKES_LOW)]);
      const [hi, lo] = await stakesIdx;
      const q = await embed([text]);
      const h = Math.max(...hi.scores(q)), l = Math.max(...lo.scores(q));
      return clamp(0.5 + (h - l) * 1.6, 0, 1);
    } catch {
      stakesIdx = null;
      return 0.4;
    }
  }

  // The game's scenes (cast/scenes.ts), embedded once: how moments like this one unfold.
  let scenesIdx: Promise<{ scenes: Scene[]; index: EmbeddingIndex }> | null = null;
  async function scenesFor(text: string, n = 3): Promise<Scene[]> {
    try {
      scenesIdx ??= (async () => {
        const scenes = loadScenes(ctx.gameDb, ctx.init().skills);
        return { scenes, index: await indexOf(ctx.repo, 'scenes', scenes.map(sceneText)) };
      })();
      const { scenes, index } = await scenesIdx;
      const scores = index.scores(await embed([text]));
      const order = [...scores.keys()].sort((a, b) => scores[b] - scores[a]);
      const out: Scene[] = [];
      const titles = new Set<string>();
      for (const i of order) {
        if (titles.has(scenes[i].title)) continue; // one per conversation, so they differ
        titles.add(scenes[i].title);
        out.push(scenes[i]);
        if (out.length >= n) break;
      }
      return out;
    } catch (e) {
      scenesIdx = null;
      console.error('[life] scenes failed:', message(e));
      return [];
    }
  }

  // The runs of skills talking to each other (cast/runs.ts), embedded once.
  let runsIdx: Promise<{ runs: Run[]; index: EmbeddingIndex }> | null = null;
  async function runsFor(text: string, n = 2): Promise<Run[]> {
    try {
      runsIdx ??= (async () => {
        const runs = loadRuns(ctx.gameDb, ctx.init().skills);
        return { runs, index: await indexOf(ctx.repo, 'runs', runs.map(runText)) };
      })();
      const { runs, index } = await runsIdx;
      const scores = index.scores(await embed([text]));
      // The closest runs of four or more, then one of the long ones at random, for range.
      const close = [...scores.keys()].filter((i) => runs[i].lines.length >= 4).sort((a, b) => scores[b] - scores[a]).slice(0, n).map((i) => runs[i]);
      const long = runs.filter((r) => r.lines.length >= 7 && !close.includes(r));
      return long.length ? [...close, long[Math.floor(Math.random() * long.length)]] : close;
    } catch (e) {
      runsIdx = null;
      console.error('[life] runs failed:', message(e));
      return [];
    }
  }

  // The situations, by the ways a person says them. The plan has the last word.
  let situationsIdx: Promise<EmbeddingIndex> | null = null;
  async function situationsFor(text: string, n = 3): Promise<Situation[]> {
    try {
      situationsIdx ??= indexOf(ctx.repo, 'situations', situationLines.map((l) => l.text));
      return closest((await situationsIdx).scores(await embed([text])), n);
    } catch (e) {
      situationsIdx = null;
      console.error('[life] situations failed:', message(e));
      return [];
    }
  }

  return { meaningOf, stakesOf, scenesFor, runsFor, situationsFor };
}

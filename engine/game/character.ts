// You, as the game sees you: how much you want each skill and thought to speak, your levels
// (from your messages, the character page and your thoughts' effects), and your experience.
import { readFileSync } from 'node:fs';
import { ATTRS } from '../constants/checks.ts';
import { REPO_FILES } from '../constants/files.ts';
import { readJson, writeJson } from '../utils/json.ts';
import { clamp } from '../utils/random.ts';
import { row } from '../utils/sqlite.ts';
import { cabinetRows } from './store/index.ts';
import type { GameContext } from './context.ts';
import type { Character, Weights } from '../types/index.ts';

export interface Progress {
  xp: number;
  into: number;
  next: number;
  earned: number;
  spent: number;
  available: number;
}

export interface CharacterApi {
  readWeights(): Weights;
  saveWeights(w: Partial<Record<keyof Weights, Record<string, unknown>>>): { ok: true } & Weights;
  weightOf(kind: keyof Weights, id: string): number;
  levelOf(id: string): number;
  progress(): Progress;
  character(): Character | null;
  saveLevels(levels: Record<string, number>): Record<string, number>;
  spendOnForgetting(): void;
}

const count = (ctx: GameContext, sql: string) => row<{ n: number }>(ctx.init().db.prepare(sql))?.n ?? 0;

export function createCharacter(ctx: GameContext): CharacterApi {
  // How much you want each skill and thought to speak: 1 as it comes, 0 never, up to 3 a lot.
  // Set on the settings page; read fresh every turn.
  const weightsFile = ctx.file(REPO_FILES.weights);
  const readWeights = (): Weights => {
    try {
      return { skills: {}, thoughts: {}, ...(JSON.parse(readFileSync(weightsFile, 'utf8')) as Partial<Weights>) };
    } catch {
      return { skills: {}, thoughts: {} };
    }
  };
  const weightOf = (kind: keyof Weights, id: string): number => {
    const w = Number(readWeights()[kind]?.[id]);
    return Number.isFinite(w) ? clamp(w, 0, 3) : 1;
  };
  // Your levels as you set them on the character page, over the ones read from your messages.
  const characterFile = ctx.file(REPO_FILES.character);
  let character = readJson<Character>(characterFile);
  const statLevel = (id: string) => ctx.init().stats?.skills?.[id]?.level ?? 3;
  const baseLevel = (id: string) => character?.levels?.[id] ?? statLevel(id);

  // A thought's effects, as the game gives them: its research effects while internalizing,
  // its completion effects once held. "+1 Espirit de Corps", "-1 Drama", "+1 Psyche" (every Psyche skill).
  function effectsOn(id: string): number {
    const { skills, thoughts, db } = ctx.init();
    const skill = skills.find((s) => s.id === id);
    let sum = 0;
    for (const r of cabinetRows(db)) {
      const t = thoughts.find((x) => x.id === r.thoughtId);
      for (const e of t?.effects ?? []) {
        if (e.when !== (r.state === 'internalized' ? 'completion' : 'research')) continue;
        const m = /^([+-]\d+)\s+(.+)$/.exec(e.bonus ?? '');
        if (!m) continue;
        const target = m[2].toLowerCase().replace('espirit', 'esprit').replace(/\s*\(.*\)$/, '').trim();
        if (target === skill?.name.toLowerCase() || ATTRS[target] === skill?.attribute) sum += Number(m[1]);
      }
    }
    return sum;
  }
  // Your level in a skill: from your messages (3 if no stats yet), with your thoughts' effects.
  const levelOf = (id: string) => clamp(baseLevel(id) + effectsOn(id), 1, 10);

  // Experience, earned by playing, across every thread: 10 for each thing you say, 20 for
  // each check you pass, 30 for each thought you internalize. Every 100 is a skill point,
  // spent raising skills on the character page (each level above what your messages
  // gave) or forgetting a thought.
  function progress(): Progress {
    const { skills } = ctx.init();
    const said = count(ctx, "select count(*) n from turns where who = 'You'");
    const passed = count(ctx, "select count(*) n from turns where who = 'You' and roll like '%\"success\":true%'");
    const held = count(ctx, "select count(*) n from cabinet where state = 'internalized'");
    // And, as Fr0do/inland-empire does it, every passive check the skills roll: 10 for a
    // success, 5 for a failure.
    const passiveOk = count(ctx, "select count(*) n from turns where who not in ('You', 'Thought') and checkLabel like '%: Success'");
    const passiveFail = count(ctx, "select count(*) n from turns where who not in ('You', 'Thought') and checkLabel like '%: Failure'");
    const xp = said * 10 + passed * 20 + held * 30 + passiveOk * 10 + passiveFail * 5;
    const earned = Math.floor(xp / 100);
    const raised = skills.reduce((n, s) => n + Math.max(0, (character?.levels?.[s.id] ?? 0) - statLevel(s.id)), 0);
    const spent = raised + (character?.forgotten ?? 0);
    return { xp, into: xp % 100, next: 100, earned, spent, available: earned - spent };
  }

  return {
    readWeights,
    weightOf,
    levelOf,
    progress,
    character: () => character,
    saveWeights({ skills = {}, thoughts = {} }) {
      const tidy = (o: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(o).filter(([, v]) => Number.isFinite(Number(v))).map(([k, v]): [string, number] => [k, clamp(Math.round(Number(v) * 4) / 4, 0, 3)]).filter(([, v]) => v !== 1));
      const out: Weights = { skills: tidy(skills), thoughts: tidy(thoughts) };
      writeJson(weightsFile, out);
      return { ok: true, ...out };
    },
    // Your levels as set on the character page: only the 24 skills, whole levels 1..20.
    saveLevels(levels) {
      const { skills } = ctx.init();
      const tidy = Object.fromEntries(skills.filter((s) => Number.isFinite(levels[s.id])).map((s) => [s.id, clamp(Math.round(levels[s.id]), 1, 20)]));
      character = { ...(character ?? {}), at: new Date().toISOString(), levels: tidy }; // keeps the forgotten-thought count
      writeJson(characterFile, character);
      return tidy;
    },
    // Forgetting a thought costs a skill point, counted here.
    spendOnForgetting() {
      character = { ...(character ?? { levels: {} }), forgotten: (character?.forgotten ?? 0) + 1, at: new Date().toISOString() };
      writeJson(characterFile, character);
    },
  };
}

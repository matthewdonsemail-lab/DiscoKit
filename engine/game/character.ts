// You, as the game sees you: how much you want each skill and thought to speak, your levels
// (your sheet, sheet.ts, and your thoughts' effects), and your experience.
import { readFileSync } from 'node:fs';
import { ATTRS } from '../constants/checks.ts';
import { REPO_FILES } from '../constants/files.ts';
import { readJson, writeJson } from '../utils/json.ts';
import { clamp } from '../utils/random.ts';
import { row, rows } from '../utils/sqlite.ts';
import { cabinetRows } from './store/index.ts';
import type { GameContext } from './context.ts';
import { begin, buySlot, learn, levelOn, progressOf, slotsOf, type Progress, type Sheet } from './sheet.ts';
import { conditionAfter, type Condition } from './outcomes.ts';
import type { Character, Check, Weights } from '../types/index.ts';

export type { Progress } from './sheet.ts';

// Where a level comes from: its attribute, points learned, the signature, and each thought moving it.
export interface LevelParts {
  level: number;
  thoughts: { name: string; bonus: number }[];
}

// The sheet as the page needs it: with how far each skill goes and what your thoughts add.
export interface SheetView extends Sheet {
  bonus: Record<string, number>;
}

export interface CharacterApi {
  readWeights(): Weights;
  saveWeights(w: Partial<Record<keyof Weights, Record<string, unknown>>>): { ok: true } & Weights;
  weightOf(kind: keyof Weights, id: string): number;
  levelOf(id: string): number;
  levelParts(id: string): LevelParts;
  // Every check you've rolled, oldest first, and the health and morale they leave you.
  rolls(): Check[];
  condition(): Condition;
  progress(): Progress;
  sheet(): SheetView;
  // Each of these: why not, or null once it's done and saved.
  begin(attributes: Record<string, number>, signature: string): string | null;
  learn(more: Record<string, number>): string | null;
  buySlot(): string | null;
  slots(): number;
  // The skills raised since the last turn, and forgetting them once the lines have said so.
  raised(): { id: string; name: string; from: number; to: number }[];
  saidRaised(): void;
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
  // Your sheet (game/sheet.ts), as saved; until you accept one, a suggestion from your own messages.
  const characterFile = ctx.file(REPO_FILES.character);
  const read = readJson<Partial<Character>>(characterFile);
  let saved: Character | null = read?.attributes && read.signature ? (read as Character) : null; // an older file kept levels: not a sheet
  function sheetNow(): Character {
    if (saved) return saved;
    const { stats, skills } = ctx.init();
    const strongest = [...skills].sort((a, b) => (stats?.skills?.[b.id]?.z ?? 0) - (stats?.skills?.[a.id]?.z ?? 0))[0]!.id;
    return { begun: false, attributes: (stats?.attributes as Character['attributes']) ?? { Intellect: 3, Psyche: 3, Physique: 3, Motorics: 3 }, signature: strongest, learned: {}, slots: 0, forgotten: 0 };
  }
  const save = (next: Character) => {
    saved = { ...next, at: new Date().toISOString() };
    writeJson(characterFile, saved);
  };
  const skillOf = (id: string) => ctx.init().skills.find((s) => s.id === id);
  const baseLevel = (id: string) => { const s = skillOf(id); return s ? levelOn(sheetNow(), s) : 3; };

  // A thought's effects, as the game gives them: its research effects while internalizing,
  // its completion effects once held. "+1 Espirit de Corps", "-1 Drama", "+1 Psyche" (every Psyche skill).
  function effectsOn(id: string): LevelParts['thoughts'] {
    const { skills, thoughts, db } = ctx.init();
    const skill = skills.find((s) => s.id === id);
    const out: LevelParts['thoughts'] = [];
    for (const r of cabinetRows(db)) {
      if (r.state === 'gained') continue; // not in a slot: it does nothing yet
      const t = thoughts.find((x) => x.id === r.thoughtId);
      for (const e of t?.effects ?? []) {
        if (e.when !== (r.state === 'internalized' ? 'completion' : 'research')) continue;
        const m = /^([+-]\d+)\s+(.+)$/.exec(e.bonus ?? '');
        if (!m) continue;
        const target = m[2].toLowerCase().replace('espirit', 'esprit').replace(/\s*\(.*\)$/, '').trim();
        if (target === skill?.name.toLowerCase() || ATTRS[target] === skill?.attribute) out.push({ name: t!.name, bonus: Number(m[1]) });
      }
    }
    return out;
  }
  const bonusOf = (id: string) => effectsOn(id).reduce((n, e) => n + e.bonus, 0);
  // Your level in a skill: the sheet's, with your thoughts' effects.
  const levelOf = (id: string) => Math.max(1, baseLevel(id) + bonusOf(id));
  const levelParts = (id: string): LevelParts => ({ level: levelOf(id), thoughts: effectsOn(id) });
  const rolls = (): Check[] => rows<{ roll: string }>(ctx.init().db.prepare("select roll from turns where who = 'You' and roll is not null order by id")).map((r) => JSON.parse(r.roll) as Check);
  const condition = () => conditionAfter(rolls(), levelOf('endurance'), levelOf('volition'));

  // Experience, earned by playing, across every thread (what each is worth: sheet.ts).
  function progress(): Progress {
    return progressOf(sheetNow(), {
      said: count(ctx, "select count(*) n from turns where who = 'You'"),
      passed: count(ctx, "select count(*) n from turns where who = 'You' and roll like '%\"success\":true%'"),
      thought: count(ctx, "select count(*) n from cabinet where state = 'internalized'"),
      passive: count(ctx, "select count(*) n from turns where who not in ('You', 'Thought') and checkLabel like '%: Success'"),
    });
  }
  // A new sheet saved, or why there isn't one.
  const settle = (next: Sheet | string): string | null => {
    if (typeof next === 'string') return next;
    save({ ...sheetNow(), ...next });
    return null;
  };

  return {
    readWeights,
    weightOf,
    levelOf,
    levelParts,
    rolls,
    condition,
    progress,
    sheet: () => ({ ...sheetNow(), bonus: Object.fromEntries(ctx.init().skills.map((s) => [s.id, bonusOf(s.id)])) }),
    begin: (attributes, signature) => settle(begin(sheetNow(), attributes, signature, ctx.init().skills)),
    learn(more) {
      const was = sheetNow();
      const next = learn(was, more, progress().available, ctx.init().skills);
      if (typeof next === 'string') return next;
      // Remember which skills went up, and from where, until the next lines have said so.
      const raised = { ...(was.raised ?? {}) };
      for (const [id, n] of Object.entries(more)) if (n) raised[id] ??= baseLevel(id);
      save({ ...was, ...next, raised });
      return null;
    },
    buySlot: () => settle(buySlot(sheetNow(), progress().available)),
    slots: () => slotsOf(sheetNow()),
    raised: () => Object.entries(sheetNow().raised ?? {}).flatMap(([id, from]) => {
      const s = skillOf(id);
      return s ? [{ id, name: s.name, from, to: baseLevel(id) }] : [];
    }),
    saidRaised() {
      if (saved?.raised && Object.keys(saved.raised).length) save({ ...saved, raised: {} });
    },
    saveWeights({ skills = {}, thoughts = {} }) {
      const tidy = (o: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(o).filter(([, v]) => Number.isFinite(Number(v))).map(([k, v]): [string, number] => [k, clamp(Math.round(Number(v) * 4) / 4, 0, 3)]).filter(([, v]) => v !== 1));
      const out: Weights = { skills: tidy(skills), thoughts: tidy(thoughts) };
      writeJson(weightsFile, out);
      return { ok: true, ...out };
    },
    // Forgetting a thought costs a skill point, counted here.
    spendOnForgetting() {
      const now = sheetNow();
      save({ ...now, forgotten: now.forgotten + 1 });
    },
  };
}

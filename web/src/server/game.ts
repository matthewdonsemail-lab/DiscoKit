// The game engine (engine/lifeGame.ts), one instance for the whole server. In development it's
// kept across hot reloads, so the database and voice pool aren't reopened on every edit,
// and made again only when the engine's own files change.
import { resolve } from 'node:path';
import { readdirSync, statSync } from 'node:fs';
import { createLifeGame, type Steering } from '../../../engine/index.ts';

const repo = resolve(process.cwd(), '..');

export type ThreadSummary = { id: number; startedAt: string; lastAt: string; lines: number; title: string; last: string; open: boolean };

export type ContextInfo = { total: number; fixed: number; summary: number; turns: number; turnCount: number; compacted: number; compactAt: number; untilCompaction: number; lastPrompt: number | null };

export type Weights = {
  skills: { id: string; name: string; cls: string; weight: number }[];
  thoughts: { id: string; name: string; weight: number }[];
};

export type LifeGame = {
  session(opts?: { open?: boolean }): Promise<unknown>;
  newSession(): { ok: boolean };
  threads(): ThreadSummary[];
  newThread(): { ok: boolean; id: number };
  openThread(id: number): { ok: boolean; id?: number; error?: string };
  turn(body: unknown, emit: (event: unknown) => void, steering?: Steering): Promise<void>;
  weights(): Weights;
  context(): ContextInfo;
  saveWeights(w: { skills?: Record<string, number>; thoughts?: Record<string, number> }): unknown;
  voices(message: string): Promise<unknown>;
  stats(opts?: { fresh?: boolean }): unknown;
  saveCharacter(body: unknown): unknown;
  skill(id: string): unknown;
  around(id: string): unknown;
  voiceFile(name: string): Promise<string | null>;
  voiceLive(name: string): ReadableStream<Uint8Array> | null;
  progress(): unknown;
  heard(steps: unknown): void;
  journal(): unknown;
  markTask(key: string, state: string | boolean): unknown;
  cabinetView(): unknown;
  forgetThought(id: string): unknown;
  researchThought(id: string): unknown;
};

// Every .ts file under engine/.
const engineFiles = (): string[] =>
  readdirSync(resolve(repo, 'engine'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts'))
    .map((f) => `engine/${f}`);

// When the engine's files last changed.
const stamp = () =>
  [...engineFiles(), 'data/skillCards.json']
    .map((f) => {
      try {
        return statSync(resolve(repo, f)).mtimeMs;
      } catch {
        return 0;
      }
    })
    .join('|');

const g = globalThis as unknown as { lifeGame?: LifeGame; lifeGameStamp?: string };
const now = stamp();
if (!g.lifeGame || g.lifeGameStamp !== now) {
  g.lifeGame = createLifeGame({
    root: resolve(repo, 'discoelysiumgame'),
    gameDb: resolve(repo, 'data/disco-api/disco.db'),
    repo,
  }) as LifeGame;
  g.lifeGameStamp = now;
}
export const game: LifeGame = g.lifeGame;
export { repo };

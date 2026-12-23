// Keeps each thought in the cabinet his (prompt/ownThoughts.ts), in life.db. After a turn, one
// small request to SubQ covers all that need it: one that's just come to him gets its problem;
// one he's internalizing takes in what he's said since; and on its last turn its solution is
// written, so it's ready when it finishes. Nothing to add, nothing sent.
import { savant } from '../subq/index.ts';
import { discoveredIn } from '../thoughts/discovered.ts';
import { rows } from '../utils/sqlite.ts';
import { jsonrepair } from 'jsonrepair';
import { EXCLUDE } from '../constants/patterns.ts';
import { shaped, shapingMessages, type Said, type Shaping } from '../prompt/ownThoughts.ts';
import type { Settled } from '../prompt/settled.ts';
import { cabinetRows, saveOwn } from './store/index.ts';
import type { GameContext } from './context.ts';
import type { Thought } from '../types/index.ts';

// Room for the reply. Most of it is for its reasoning, which counts; only what's used is paid for.
const TOKENS = 8000;
const PART_TOKENS = 4000; // more for each problem or solution to write
const AT_ONCE = 2;
const LIMIT = 150e3; // the longest one request is waited for
const REST = 5 * 60e3; // after a failure, opening the cabinet waits this long to ask again

// The one about ending it all is the game's own: it's never written about him.
export const canBeHis = (t: Thought | undefined): boolean => !!t && !EXCLUDE.test(`${t.id} ${t.name} ${t.problem}`);

export interface OwnThoughts {
  // Write what's wanting. Resolves when it's done, or has failed (it's asked for again later).
  shape(): Promise<void>;
  // The same, asked by the page: only for words that are missing, and not straight after a failure.
  fill(): boolean;
}

const inTime = <T>(p: Promise<T>): Promise<T> => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('no answer in time')), LIMIT); })]).finally(() => clearTimeout(t));
};

export function createOwnThoughts(ctx: GameContext, thoughtOf: (id: string) => Thought | undefined): OwnThoughts {
  let running: Promise<void> | null = null;
  let failedAt = 0;

  const saidSoFar = () => rows<Said>(ctx.init().db.prepare("select id, threadId, at, text from turns where who = 'You' order by id"));

  function jobs(newest: number): Shaping[] {
    const found = discoveredIn(ctx.repo);
    return cabinetRows(ctx.init().db).flatMap((r): Shaping[] => {
      const t = thoughtOf(r.thoughtId);
      if (!t || !canBeHis(t)) return [];
      const own = r.own;
      const want: Shaping['want'] = [];
      if (!own?.problem) want.push('problem');
      if (!own?.solution && (r.state === 'internalized' || (r.state === 'internalizing' && r.turnsLeft <= 1))) want.push('solution');
      const more = r.state === 'internalizing' && newest > (own?.upTo ?? 0); // he's said something since
      return want.length || more ? [{ t, own, want, elsewhere: (found[t.id]?.evidence ?? []).slice(0, 3).map((e) => e.text) }] : [];
    });
  }

  async function run(): Promise<void> {
    const { db } = ctx.init();
    const said = saidSoFar();
    const newest = said.at(-1)?.id ?? 0;
    const todo = jobs(newest);
    if (!todo.length || !said.length) return;
    const settled = rows<{ settled: string | null }>(db.prepare('select settled from threads order by id')).flatMap((x) => (JSON.parse(x.settled ?? 'null') as Settled | null)?.items ?? []).slice(-40).map((x) => x.text);
    failedAt = 0;
    // A couple at a time, so each is his as soon as it's written.
    for (let i = 0; i < todo.length; i += AT_ONCE) {
      const batch = todo.slice(i, i + AT_ONCE);
      const used = cabinetRows(db).filter((r) => !batch.some((j) => j.t.id === r.thoughtId)).flatMap((r) => r.own?.from ?? []);
      try {
        const room = TOKENS + PART_TOKENS * batch.reduce((n, j) => n + j.want.length, 0);
        const out = await inTime(savant(shapingMessages(batch, said, settled, used), room));
        if (!out.text.includes('{')) throw new Error(`nothing came back (stopped: ${out.finish}, ${(out.usage.completion_tokens ?? 0).toLocaleString()} tokens used)`);
        const body = out.text.slice(out.text.indexOf('{'), out.text.lastIndexOf('}') + 1);
        const made = shaped(JSON.parse(jsonrepair(body)), batch, said, newest);
        for (const [id, own] of made) saveOwn(db, thoughtOf(id)!, own);
        const short = batch.filter((j) => j.want.some((p) => !made.get(j.t.id)?.[p])).map((j) => j.t.id);
        if (short.length) failedAt = Date.now();
        console.log(`[life] thoughts: ${[...made.keys()].join(', ') || 'none'} written from ${said.length} things he's said (${(out.usage.prompt_tokens ?? 0).toLocaleString()} tokens in, ${(out.usage.completion_tokens ?? 0).toLocaleString()} out)${short.length ? `; not fit to show: ${short.join(', ')}` : ''}`);
      } catch (e) {
        failedAt = Date.now();
        console.error('[life] thoughts not written:', e instanceof Error ? e.message : e);
        return; // the rest are asked for again later
      }
    }
  }

  // One at a time: asked while one's being written, it runs once more after it.
  let again: Promise<void> | null = null;
  const start = () => (running = run().finally(() => { running = null; }));
  const shape = (): Promise<void> => {
    if (!running) return start();
    return (again ??= running.then(() => { again = null; return start(); }));
  };
  const missing = () => cabinetRows(ctx.init().db).some((r) => canBeHis(thoughtOf(r.thoughtId)) && (!r.own?.problem || (r.state === 'internalized' && !r.own.solution)));
  return {
    shape,
    fill() {
      if (running) return missing();
      if (!missing() || Date.now() - failedAt < REST || !saidSoFar().length) return false;
      void start();
      return true;
    },
  };
}

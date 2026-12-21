// Your life as one Disco Elysium thread, written by SubQ Savant.
//
// Savant holds a single cached prefix (prompt/prefix.ts):
//   - the whole cast: all 24 skills' cards and every line each speaks in the game
//     (data/disco-api/disco.db), as written
//   - your life: the conversations from log.db that match the skills, gathered
//     round-robin across all 24 (FTS5 bm25), up to LIFE_CONTEXT_TOKENS
// Each turn (turn/) adds who speaks (drawn from the skills ranked for what you said), any
// check you rolled, the speakers' pairs, and log.db hits for your words; a thinking pass
// plans it, and a writing pass voices every speaker together, plus your next options.
//
// The thread lives in its own SQLite database, data/life.db (store/).
//
// This is the game, framework-free: the Vite plugin (engine/vite/) and the Next.js app
// (web/) both use it.
import { createContext, type GameOptions } from './context.ts';
import { createCharacter } from './character.ts';
import { createCabinet } from './cabinet.ts';
import { createMeaning } from './meaning.ts';
import { rank, rankThoughts } from './ranking.ts';
import { contextNow } from './history.ts';
import { voicedThought, thoughtRefs } from './thoughtVoice.ts';
import { runTurn, type TurnDeps } from './turn/index.ts';
import { currentThread, closeThreads, listThreads, newThread, openThread } from './store/index.ts';
import { computeStats } from '../stats/index.ts';
import { discoveredIn } from '../thoughts/discovered.ts';
import { setSubqRepo } from '../subq/index.ts';
import { hasLocalDb, setLogRepo } from '../logAccess/index.ts';
import { ATTR_CLASS } from '../constants/checks.ts';
import { LOG_DB } from '../constants/owner.ts';
import { REPO_FILES } from '../constants/files.ts';
import type { Emit, Thread, TurnRequest } from '../types/index.ts';

export type { GameOptions } from './context.ts';
export type { CabinetView } from './cabinet.ts';
export type { Progress } from './character.ts';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function createLifeGame(opts: GameOptions) {
  const ctx = createContext(opts);
  setSubqRepo(ctx.repo);
  setLogRepo(ctx.repo);
  const me = createCharacter(ctx);
  const cabinet = createCabinet(ctx, me);
  const deps: TurnDeps = { ctx, me, cabinet, meaning: createMeaning(ctx) };
  const current = (): Thread => currentThread(ctx.init().db, cabinet.list());
  const turn = (req: TurnRequest, emit: Emit | null = null) => runTurn(deps, req, emit);

  // A thread opens once: a second ask while its opening is being written (a reload, or the
  // page asking twice) doesn't write and pay for another.
  const opening = new Set<number>();
  async function openOnce<T>(id: number, run: () => Promise<T>, busy: () => T | void = () => {}): Promise<T | void> {
    if (opening.has(id)) return busy();
    opening.add(id);
    try {
      return await run();
    } finally {
      opening.delete(id);
    }
  }

  return {
    // The current thread; a new one opens like the game, a voice speaking and options ready.
    // With { open: false } it comes back as it is, empty or not, and the page streams the
    // opening itself (POST /api/turn { opening: true }), so the lines show as they're written.
    async session({ open = true }: { open?: boolean } = {}): Promise<Thread> {
      let thread = current();
      if (open && !thread.turns.length) {
        await openOnce(thread.id, () => turn({ opening: true }));
        thread = current();
      }
      return thread;
    },
    newSession: () => closeThreads(ctx.init().db),
    threads: () => listThreads(ctx.init().db, current().id),
    newThread: () => newThread(ctx.init().db),
    openThread: (id: number) => openThread(ctx.init().db, id),
    // What a message would rank, by meaning and words, and the lines each top skill would be
    // shown: for checking the local model's choices without playing a turn.
    async rankFor(text: string) {
      const meaning = await deps.meaning.meaningOf(text);
      const held = new Set(cabinet.rows().map((r) => r.thoughtId));
      const skills = rank(ctx, text, meaning).slice(0, 5).map((r) => ({ name: r.name, score: +r.score.toFixed(2), example: meaning?.linesFor(r.id, 1)[0]?.slice(0, 110) }));
      const thoughts = rankThoughts(ctx, me, held, text, new Map(), meaning).slice(0, 5).map((r) => ({ name: r.name, score: +r.score.toFixed(2) }));
      const wordsOnly = rank(ctx, text, null).slice(0, 5).map((r) => r.name);
      return { meaning: !!meaning, stakes: +(await deps.meaning.stakesOf(text)).toFixed(2), skills, wordsOnly, thoughts };
    },
    // How full the context is, for the meter under the chat box.
    context: () => contextNow(ctx, current()),
    // Clone every skill's voice ahead of time (Pocket TTS), so no first line waits for it.
    async warmVoices(): Promise<string[]> {
      const { skills, cast, thoughts } = ctx.init();
      const { voice } = ctx;
      const done: string[] = [];
      // Skills: their medium-length lines (clean, in their normal delivery), longest first.
      for (const s of skills) {
        const refs = cast.get(s.id)!.lines.filter((l): l is typeof l & { clip: string } => !!l.clip && l.text.length >= 60 && l.text.length <= 240).sort((a, b) => b.text.length - a.text.length).map((l) => ({ clip: l.clip, text: l.text }));
        if (await voice.warm(s.name, refs).catch((e: unknown) => (voice.log(`warm ${s.name}: ${message(e)}`), null))) done.push(s.name);
      }
      // Thoughts with recordings: their main speaker's lines first.
      for (const t of thoughts.filter(voicedThought)) {
        if (await voice.warm(t.name, thoughtRefs(ctx, t)).catch((e: unknown) => (voice.log(`warm ${t.name}: ${message(e)}`), null))) done.push(t.name);
      }
      return done;
    },
    // How much each skill and thought speaks, for the settings page, and saving it.
    weights() {
      const { skills, thoughts } = ctx.init();
      const w = me.readWeights();
      const found = discoveredIn(ctx.repo);
      const held = new Set(cabinet.rows().map((r) => r.thoughtId));
      return {
        skills: skills.map((s) => ({ id: s.id, name: s.name, cls: ATTR_CLASS[s.attribute], weight: w.skills[s.id] ?? 1 })),
        thoughts: thoughts.map((t) => ({ id: t.id, name: t.name, found: !!(held.has(t.id) || found[t.id]?.discovered), weight: w.thoughts[t.id] ?? 1 })),
      };
    },
    saveWeights: (w: { skills?: Record<string, unknown>; thoughts?: Record<string, unknown> } = {}) => me.saveWeights(w),
    // Your thoughts weighed against some text, closest first: the ones a turn would light.
    thoughtsFor: (text: string) => {
      const held = new Set(cabinet.rows().map((r) => r.thoughtId));
      return rankThoughts(ctx, me, held, text).slice(0, 5).map((r) => ({ id: r.id, name: r.name, score: +r.score.toFixed(2), held: r.held }));
    },
    // One turn; emit(event) gets each event as it happens (check, thinking, voice, audio, thought, options, error).
    async turn(body: TurnRequest, emit: Emit): Promise<void> {
      try {
        if (body?.opening) {
          const thread = current();
          if (thread.turns.length) return emit({ type: 'opened' }); // opened already
          await openOnce(thread.id, () => turn(body, emit), () => emit({ type: 'error', error: 'This thread is already opening' }));
          return;
        }
        await turn(body, emit);
      } catch (e) {
        console.error('[life]', e);
        emit({ type: 'error', error: message(e) });
      }
    },
    voices: (said: string) => turn({ say: said }),
    stats({ fresh = false }: { fresh?: boolean } = {}) {
      const state = ctx.init();
      if (fresh && hasLocalDb()) state.stats = computeStats(LOG_DB, state.skills, ctx.file(REPO_FILES.stats));
      return state.stats ? { ...state.stats, progress: me.progress(), character: me.character()?.levels ?? null, levels: Object.fromEntries(state.skills.map((s) => [s.id, me.levelOf(s.id)])), cabinet: cabinet.list() } : null;
    },
    // Your levels as set on the character page: only the 24 skills, whole levels 1..20.
    saveCharacter(levels: Record<string, number> = {}) {
      return { ok: true, levels: me.saveLevels(levels), progress: me.progress() };
    },
    // A spoken line's mp3 on disk, or null.
    voiceFile: (name: string) => ctx.voice.fileOf(name),
    progress: () => me.progress(),
    // The Thought Cabinet screen, and researching and forgetting thoughts.
    cabinetView: () => cabinet.view(),
    researchThought: (id: string) => cabinet.research(id),
    forgetThought: (id: string) => cabinet.forget(id),
  };
}

export type LifeGame = ReturnType<typeof createLifeGame>;

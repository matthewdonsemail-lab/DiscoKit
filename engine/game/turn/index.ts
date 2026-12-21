// One turn: you say something (or pick an option, or the thread opens), the skills are
// ranked into a shortlist, your messages are searched, the thinking pass works out what's
// going on and, from that, who speaks and in what order; the game's scenes like it are found,
// the passive checks rolled, and the writing pass performs it in the skills' voices, and the lines, their audio, your options and any
// thought follow down the stream.
import { ASKS, DIRECT, LOST, ABOUT_ME, CRISIS } from '../../constants/patterns.ts';
import { SHAPES_MANY, SHAPES_ONE, SHAPE_DIRECT } from '../../constants/shapes.ts';
import { COMPACT_AT } from '../../constants/context.ts';
import { onRateWait } from '../../subq/index.ts';
import { turnBrief, overused, PERFORM_PLAN, scenesForPrompt, sceneOutline, shortlist, castAsk, parseCast, sectionOf, beatOf, recentVoices, ledgerForPlan, scenesWithLedger, updateLedger, fullScenes, scenesShown, runsForPrompt, settledForPrompt, updateSettled } from '../../prompt/index.ts';
import { pairsFor, conversationText } from '../../cast/index.ts';
import { latest, memoriesFor } from '../../life/index.ts';
import { pickOne } from '../../utils/random.ts';
import { addTurn, currentThread } from '../store/index.ts';
import { prefixOf } from '../prefix.ts';
import { compact, contextNow, recentHistory } from '../history.ts';
import { rank, rankThoughts, drawThought } from '../ranking.ts';
import { passiveChecks, rollCheck } from '../checks.ts';
import { chooseSpeakers, classOf, speakerList } from './speakers.ts';
import { thinkItThrough } from './plan.ts';
import { writeLines } from './write.ts';
import { speakLines } from './voices.ts';
import { toOptions } from './options.ts';
import { cabinetNow, settleThoughts, tickThoughts } from './thoughts.ts';
import type { TurnDeps } from './deps.ts';
import { appendFileSync } from 'node:fs';
import { REPO_FILES } from '../../constants/files.ts';
import type { ChatMessage, Check, Emit, Option, TimingStep, TurnRequest, TurnResult } from '../../types/index.ts';

export type { TurnDeps } from './deps.ts';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function runTurn(deps: TurnDeps, { say, option, opening = false }: TurnRequest, emitTo: Emit | null = null): Promise<TurnResult> {
  const { ctx, me, cabinet } = deps;
  onRateWait((ms) => emitTo?.({ type: 'thinking', stage: 'waiting', ms }));
  const streamed = !!emitTo; // only a streamed turn has somewhere to send its audio
  const emit: Emit = emitTo ?? (() => {});
  const { skills, db } = ctx.init();
  const thread = currentThread(db, cabinet.list());
  const started = Date.now();
  let said: string | null = null;
  let check: Check | null = null;
  if (option) {
    said = option.text;
    if (option.skill) {
      check = rollCheck(option as Option & { skill: string }, me.levelOf(option.id ?? ''));
      emit({ type: 'check', check });
    }
  } else if (!opening) said = String(say ?? '').trim();
  if (!opening && !said) throw new Error('say something');

  // Where the turn's time goes, step by step, for the page and the log.
  const timing: TimingStep[] = [];
  const prefixAt = Date.now();
  prefixOf(ctx);
  if (Date.now() - prefixAt > 50) timing.push({ label: 'Building the context', ms: Date.now() - prefixAt, detail: 'your conversations and the skills\' lines, once after a restart' });
  const lately = opening ? latest() : [];
  const about = said ?? lately.join(' ');
  const meanAt = Date.now();
  const meaning = await deps.meaning.meaningOf(about);
  const ranking = rank(ctx, about, meaning);
  timing.push({ label: 'Matching by meaning (local MiniLM)', ms: Date.now() - meanAt, detail: meaning ? 'skills and thoughts ranked by what you meant: a shortlist for the plan' : 'model unavailable, words only' });

  // The Thought Cabinet ticks over: each internalizing thought is one turn closer.
  const internalized = opening ? [] : tickThoughts(deps);
  const recent = new Map<string, number>();
  for (const t of thread.turns.slice(-30)) if (String(t.id ?? '').startsWith('thought:') && t.who !== 'Thought') recent.set(t.id!.slice(8), (recent.get(t.id!.slice(8)) ?? 0) + 1);
  const held = new Set(cabinet.rows().map((r) => r.thoughtId));
  const thoughtRanking = rankThoughts(ctx, me, held, about, recent, meaning);
  const cabinetLines = cabinetNow(deps);
  const clsOf = classOf(skills);

  const memAt = Date.now();
  const memories = await memoriesFor(said);
  timing.push({ label: 'Searching your messages', ms: Date.now() - memAt, detail: `${memories.length} found` });
  emit({ type: 'thinking', stage: 'remembered', count: memories.length });
  // Is he asking for something to be looked up or done? Then the first round must use a tool.
  const asked = !!said && ASKS.test(said);
  const lost = !!said && LOST.test(said);
  // Has this been circling? His last three messages all about himself, none asking for anything.
  const lastYours = thread.turns.filter((t) => t.who === 'You').slice(-3).map((t) => t.text);
  const circling = lastYours.length >= 3 && lastYours.every((t) => ABOUT_ME.test(t) && !ASKS.test(t));

  // Near the compaction point: fold the older turns first.
  let threadNow = thread;
  if (contextNow(ctx, threadNow).total > COMPACT_AT) {
    emit({ type: 'thinking', stage: 'compacting' });
    if (await compact(ctx, threadNow).catch((e: unknown) => (console.error('[life] compaction failed:', message(e)), false))) threadNow = currentThread(db, cabinet.list());
  }
  let seq = thread.turns.length;
  const mine = said ? addTurn(db, thread.id, seq++, { who: 'You', text: said, check }) : null;

  // Think first: what's going on, what's true, the answer. Then, from that, who speaks.
  // The opening and a crisis have Volition alone; a check has the checked skill first.
  const fixed = opening || (!!said && CRISIS.test(said));
  const forced = check ? [ranking.find((r) => r.id === check!.id)!] : [];
  const drawn = chooseSpeakers(ranking, me, { message: said, opening, check });
  const spokeLately = recentVoices(thread.turns);
  const tune = { level: me.levelOf, weight: (id: string) => me.weightOf('skills', id) };
  const candidates = fixed ? drawn : shortlist(ranking, drawn, forced, spokeLately, tune);
  const thoughtOptions = thoughtRanking
    .filter((r) => r.weight > 0 && r.score > 0.3)
    .sort((a, b) => b.score * 0.25 ** b.recent * b.weight - a.score * 0.25 ** a.recent * a.weight)
    .slice(0, 4);
  let speakers = drawn;
  let closest = fixed ? null : drawThought(thoughtRanking);
  let plan: string | null = null;
  // How the game's skills talk to each other, closest to this moment: examples for THE EXCHANGE.
  const runs = said && !opening ? await deps.meaning.runsFor(about) : [];
  const runsPrompt = runsForPrompt(runs);
  if (said && !opening) {
    const cast = fixed
      ? `This turn's speaker: ${drawn.map((sp) => sp.name).join(', ')}.`
      : castAsk(candidates, ctx.init().cards, forced, thoughtOptions.map((r) => r.t), spokeLately, tune);
    plan = await thinkItThrough(ctx, { thread: threadNow, message: said, memories, cabinetNow: cabinetLines, cast, ledger: ledgerForPlan(thread.ledger), runs: runsPrompt, settled: settledForPrompt(thread.settled), lost, circling, asked }, emit, timing);
    if (plan) console.log(`[life] plan: ${plan.replace(/\s+/g, ' ').slice(0, 300)}`);
    const chose = plan && !fixed ? parseCast(plan, candidates, forced, thoughtOptions.map((r) => r.t)) : null;
    if (chose) {
      speakers = chose.speakers;
      closest = chose.thought ? (thoughtRanking.find((r) => r.id === chose.thought!.id) ?? null) : null;
    }
  }
  const thinking = closest?.t ?? null;
  const names = speakers.map((s) => s.name);
  if (thinking) names.push(thinking.name);
  // The speakers step forward now, chosen for what's going on.
  emit({
    type: 'thinking', stage: 'ranked',
    ranking: ranking.map((r) => ({ id: r.id, name: r.name, cls: clsOf(r.id), score: +r.score.toFixed(2) })), // all 24, closest first
    speakers: speakerList(speakers, thinking, clsOf),
    thoughts: thoughtRanking.map((r) => ({ id: `thought:${r.id}`, thoughtId: r.id, name: r.name, cls: 'thought' as const, score: +r.score.toFixed(2), held: r.held })),
  });

  // Scenes from the game like this moment, matched on what the plan worked out it's about.
  const scenesAt = Date.now();
  const reading = plan ? `${sectionOf(plan, "WHAT HE'S REALLY ASKING")} ${sectionOf(plan, 'THE ANSWER')}`.trim() : '';
  const matched = await deps.meaning.scenesFor(reading || about);
  // With the ledger's: the reference scenes this thread has been following come back.
  const scenes = scenesWithLedger(matched, thread.ledger);
  // Each whole, raw, with every conversation it leads to (cast/conversation.ts).
  const fullText = await fullScenes(scenes, (c) => conversationText(ctx.gameDb, c));
  const scenesPrompt = scenesForPrompt(scenes, fullText);
  timing.push({ label: 'Finding scenes from the game like this one', ms: Date.now() - scenesAt, detail: `${scenes.length ? scenes.map((x) => x.title).join('; ') : 'none (no local model)'} · ${Math.round(scenesPrompt.length / 4).toLocaleString()} tokens of game dialogue` });
  // The ledger: this turn's matches come in, and the beat it hits goes to the scene it follows.
  const turnNo = thread.turns.filter((t) => t.who === 'You').length + 1;
  const ledger = updateLedger(thread.ledger, matched, plan ? beatOf(sectionOf(plan, 'THE BEAT'), sectionOf(plan, "WHAT HE'S REALLY ASKING")) : '', turnNo);
  db.prepare('update threads set ledger = ? where id = ?').run(JSON.stringify(ledger), thread.id);
  // What this turn settled is kept with the thread, and what's new goes in his notes, which
  // every turn's thinking reads, in any thread.
  const { settled, added } = plan ? updateSettled(thread.settled, plan, turnNo) : { settled: thread.settled, added: [] as string[] };
  if (plan) db.prepare('update threads set settled = ? where id = ?').run(JSON.stringify(settled), thread.id);
  if (added.length) try { appendFileSync(ctx.file(REPO_FILES.notes), `${added.map((x) => `- ${x} (${new Date().toISOString().slice(0, 10)})`).join('\n')}\n`); } catch (e) { console.error('[life] notes failed:', message(e)); }

  // What this thread has been saying lately, so the voices don't repeat themselves.
  const spoke = thread.turns.filter((t) => t.who !== 'You' && t.who !== 'Thought');
  const { phrases, tics } = overused(spoke.slice(-40).map((t) => t.text));
  const ownLately = names
    .map((n) => {
      const own = spoke.filter((t) => t.who === n).slice(-3).map((t) => `  · ${t.text.slice(0, 220)}`);
      return own.length ? `${n} lately:\n${own.join('\n')}` : '';
    })
    .filter(Boolean);
  // A direct question or request gets a straight answer first; the playful shapes are only
  // for when he's talking, not asking.
  const direct = !!said && (DIRECT.test(said.trim()) || asked);
  const shape = pickOne(direct ? [SHAPE_DIRECT] : names.length > 1 ? SHAPES_MANY : SHAPES_ONE);
  // A real passive check for each speaker chosen; a failure is written as the skill misfiring.
  const stakes = await deps.meaning.stakesOf(about);
  const passives = passiveChecks(speakers, check, stakes, me.levelOf);
  const brief = turnBrief({
    opening, names, lately, check, message: said, ranking, speakers, cards: ctx.init().cards, passives, levelOf: me.levelOf, meaning,
    thinking, thinkingEvidence: closest?.evidence ?? [], stakes, lost, circling, direct, shape, ownLately, phrases, tics,
    stats: ctx.init().stats, skills, pairs: pairsFor(ctx.root, names), memories, cabinetNow: cabinetLines, asked, scenes: scenesPrompt,
  });
  const messages: ChatMessage[] = [
    { role: 'system', content: prefixOf(ctx).text },
    ...(threadNow.summary ? [{ role: 'system' as const, content: `THE STORY SO FAR (the earlier turns of this thread, compacted):\n${threadNow.summary}` }] : []),
    ...recentHistory(threadNow.turns.slice(threadNow.summaryUpTo + 1)),
  ];
  if (said) messages.push({ role: 'user', content: said });
  messages.push({ role: 'system', content: brief });
  if (plan) {
    // Who the plan is for, so the page can put each one's picture by its point, and the
    // scenes the writer follows, under it, so you can see how the turn was shaped.
    const planWho = speakerList(speakers, thinking, clsOf);
    const shown = scenes.length ? `${plan}\n${scenesShown(scenes, fullText, ledger, sceneOutline)}` : plan;
    emit({ type: 'plan', text: shown, who: planWho });
    // What this turn settled, announced as it's written into the ledger.
    if (added.length) emit({ type: 'remembered', items: added });
    if (mine != null) db.prepare('update turns set plan = ?, planWho = ? where id = ?').run(shown, JSON.stringify(planWho), mine);
    const settledText = settledForPrompt(settled);
    messages.push({ role: 'system', content: `${settledText ? `${settledText}\n\n` : ''}${runsPrompt ? `${runsPrompt}\n\n` : ''}${PERFORM_PLAN}\n\n${plan}` });
  }

  const { reply, out } = await writeLines(ctx, messages, {
    plan, asked, emit, timing,
    onGiveUp: () => { if (mine != null) db.prepare('delete from turns where id = ?').run(mine); },
  });
  const spokenOut = speakLines(deps, { lines: reply.lines ?? [], threadId: thread.id, seq, thinking, passives, check, streamed, emit, timing, wroteAt: Date.now() });
  seq = spokenOut.seq;
  const { voices, spoken } = spokenOut;

  const options = toOptions(reply.options ?? [], skills, me.levelOf);
  if (!options.length) console.error(`[life] no options in reply (finish: ${out.finish}):`, out.text.slice(-400));
  db.prepare('update threads set options = ? where id = ?').run(JSON.stringify(options), thread.id);
  emit({ type: 'options', options });
  ctx.init().lastPrompt = out.usage?.largest || out.usage?.prompt_tokens || null;
  emit({ type: 'context', context: contextNow(ctx, currentThread(db, cabinet.list())) });
  seq = settleThoughts(deps, { internalized, offeredId: String(reply.thought ?? ''), threadId: thread.id, seq, emit });

  const u = out.usage;
  await Promise.all(spoken); // each line's audio follows its text down the same stream
  const total = Date.now() - started;
  emit({ type: 'timing', total, steps: timing });
  if (mine != null) try { db.prepare('update turns set timing = ? where id = ?').run(JSON.stringify({ total, steps: timing }), mine); } catch {}
  const sum = (f: (x: TimingStep) => boolean) => timing.filter(f).reduce((n, x) => n + x.ms, 0);
  console.log(`[life] timing: ${(total / 1000).toFixed(1)}s in all; SubQ ${(sum((x) => x.label.startsWith('SubQ')) / 1000).toFixed(1)}s over ${timing.filter((x) => x.label.startsWith('SubQ')).length} rounds; lookups ${(sum((x) => x.label.startsWith('Lookup')) / 1000).toFixed(1)}s; messages ${(sum((x) => x.label.startsWith('Searching')) / 1000).toFixed(1)}s; last voice ready ${(Math.max(0, ...timing.filter((x) => x.voice).map((x) => x.ms)) / 1000).toFixed(1)}s after the lines`);
  console.log(`[life] turn: ${voices.length} voices + ${options.length} options in ${((Date.now() - started) / 1000).toFixed(1)}s, ${(u.prompt_tokens ?? 0).toLocaleString()} prompt tokens (${(u.prompt_tokens_details?.cached_tokens ?? 0).toLocaleString()} cached)`);
  return { voices, check, options, ranking };
}

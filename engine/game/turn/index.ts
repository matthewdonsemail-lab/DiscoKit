// One turn: you say something (or pick an option, or the thread opens), the skills are
// ranked into a shortlist, your messages are searched, the thinking pass works out what's
// going on and, from that, who speaks and in what order; the game's scenes like it are found,
// the passive checks rolled, and the writing pass performs it in the skills' voices, and the lines, their audio, your options and any
// thought follow down the stream.
import { taskOf } from '../journal.ts';
import { readReload } from '../../reload/index.ts';
import { reloadForPrompt } from '../../prompt/reload.ts';
import { inBackground } from '../../utils/background.ts';
import { ASKS, ORDERS, DIRECT, LOST, ABOUT_ME, CRISIS, NEVER_SAY } from '../../constants/patterns.ts';
import { dealBeliefs } from '../../constants/beliefs.ts';
import { SHAPES_ONE, SHAPES_PLAY, SHAPES_QUIET, dealShape } from '../../constants/shapes.ts';
import { storySoFar } from '../../prompt/compact.ts';
import { onRateWait } from '../../subq/index.ts';
import { FULL_PROMPT, SCENE_TOKENS } from '../../constants/context.ts';
import { stepClock, uncovered } from './clock.ts';
import { speakersLines, turnBrief, overused, PERFORM_PLAN, scenesForPrompt, sceneOutline, shortlist, castAsk, parseCast, sectionOf, beatOf, recentVoices, ledgerForPlan, scenesWithLedger, updateLedger, fullScenes, scenesShown, runsForPrompt, settledForPrompt, updateSettled, delivery, shapesForPlan, toneOf, beliefsForPlan, beliefsIn, politics, nowForPrompt, raisedRest, withoutNags, situationsForPlan, situationIn, situationForWriter, situationScenes, failureForWriter, choicesForPlan, choicesForWriter, repliesForWriter, moveIn, movesOf, reckoning, standingOdds, isErrand, voicePast, pastForPrompt } from '../../prompt/index.ts';
import { pairsFor, conversationText } from '../../cast/index.ts';
import { loadBits } from '../../cast/bits.ts';
import { latest, memoriesFor } from '../../life/index.ts';
import { addTurn, currentThread } from '../store/index.ts';
import { prefixOf } from '../prefix.ts';
import { compact, contextNow, recentHistory } from '../history.ts';
import { rank, rankThoughts, drawThought } from '../ranking.ts';
import { passiveChecks, rollCheck } from '../checks.ts';
import { conditionAfter, effectOf, poolOf, shutWhy, withRetries } from '../outcomes.ts';
import { chooseSpeakers, classOf, speakerList } from './speakers.ts';
import { thinkItThrough } from './plan.ts';
import { writeLines } from './write.ts';
import { clipsFor, createSpeaker } from './voices.ts';
import { createSteering, STEERED, type Steering } from './steering.ts';
import { openRoom, type Room } from './room.ts';
import { guardSends } from './sends.ts';
import { bySpeaker, FLOOR_PLAN } from '../../prompt/floor.ts';
import { readTranscript } from './transcript.ts';
import { callback, callbackForPlan, marksForPrompt, marksOf } from '../marks.ts';
import { toOptions } from './options.ts';
import { cabinetNow, settleThoughts, tickThoughts } from './thoughts.ts';
import type { TurnDeps } from './deps.ts';
import { appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { unbracket } from '../../utils/text.ts';
import { ATTR_CLASS } from '../../constants/checks.ts';
import { REPO_FILES } from '../../constants/files.ts';
import type { ChatMessage, Check, Emit, Gain, Option, TimingStep, TurnRequest, TurnResult } from '../../types/index.ts';

export type { TurnDeps } from './deps.ts';

const THOUGHT_WAIT = 8000; // after the voices are made, the longest a new thought's words are waited for
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function runTurn(deps: TurnDeps, req: TurnRequest, emitTo: Emit | null = null, steering: Steering = createSteering()): Promise<TurnResult> {
  try {
    return await playTurn(deps, req, emitTo, steering);
  } finally {
    steering.open(null); // whatever he says from here is his next turn
  }
}

async function playTurn(deps: TurnDeps, { say, option, opening = false }: TurnRequest, emitTo: Emit | null, steering: Steering): Promise<TurnResult> {
  const { ctx, me, cabinet } = deps;
  onRateWait((ms) => emitTo?.({ type: 'thinking', stage: 'waiting', ms }));
  const streamed = !!emitTo; // only a streamed turn has somewhere to send its audio
  const emit: Emit = emitTo ?? (() => {});
  const { skills, db } = ctx.init();
  const thread = currentThread(db, cabinet.list());
  const started = Date.now();
  let said: string | null = null;
  let check: Check | null = null;
  let spent: 'health' | 'morale' | null = null; // this roll took the last of it
  if (option) {
    said = option.text;
    if (option.skill) {
      const shut = shutWhy(thread.turns, option, me.levelOf(option.id ?? ''));
      if (shut) throw new Error(shut);
      check = rollCheck(option as Option & { skill: string }, me.levelOf(option.id ?? ''));
      // What it costs or wins back, and whether that was the last of it.
      const after = conditionAfter([...me.rolls(), check], me.levelOf('endurance'), me.levelOf('volition'));
      check.effect = effectOf(check, me.condition(), after);
      if (!check.success && !after[poolOf(check)].now) spent = poolOf(check);
      emit({ type: 'check', check });
    }
  } else if (!opening) said = String(say ?? '').trim();
  if (!opening && !said) throw new Error('say something');
  if (streamed) ctx.voice.prepare(); // the voice model loads while the lines are written
  // Said again because it was never answered: this takes the place of the one left hanging.
  const hanging = thread.turns.at(-1);
  if (!option && said && hanging?.who === 'You' && hanging.text === said) {
    db.prepare("delete from turns where text = ? and who = 'You' and id = (select id from turns where threadId = ? order by seq desc, id desc limit 1)").run(said, thread.id);
    thread.turns.pop();
  }

  // What he says while this turn goes on (steering.ts): kept as his, on the page at once, and
  // waiting here for whoever is working to take it in.
  const steers: string[] = [];
  let waiting: string[] = [];
  let keep = (_text: string): void => {}; // into the thread; from below, once it knows where
  let early: string[] | null = [];
  // He cut in on them: what he hadn't heard yet was never said.
  let shut = false; // and nor is the rest of what's being written
  steering.onUnsay((n) => {
    shut = true;
    unsay(n);
    emit({ type: 'cut', heard: n });
  });
  let unsay = (_heard: number): void => {}; // from below, once there are lines
  const heard = (text: string, n?: number) => {
    if (n != null) steering.unsay(n);
    steers.push(text);
    if (early) early.push(text);
    else keep(text);
    emit({ type: 'steered', text });
  };
  // Once the thinking is done: the voices can still be told things, but something new to be done
  // is his next turn, unless one of them has a job it could be about.
  const talkOnly = (jobs: boolean) => steering.open((text, n) => {
    if (CRISIS.test(text) || (!jobs && (ASKS.test(text) || ORDERS.test(text)))) return false;
    heard(text, n);
    waiting.push(text);
    return true;
  });
  const words = () => [said, ...steers].filter(Boolean).join('\n');
  if (said && !opening && !CRISIS.test(said)) steering.open((text) => {
    if (CRISIS.test(text)) return false; // a turn of its own, and nothing else in it
    heard(text);
    waiting.push(text);
    return true;
  });

  const before = me.progress();

  // Where the turn's time goes, step by step, for the page and the log.
  const timing: TimingStep[] = stepClock(started);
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
  // A reply he picked is talk, unless it's plainly an errand.
  // Something he asked for earlier and still hasn't got counts too, when he types.
  let asked = !!said && (((ASKS.test(said) || ORDERS.test(said)) && (!option || isErrand(said))) || (!option && !CRISIS.test(said) && !!thread.settled?.owed?.length));
  const lost = !!said && LOST.test(said);
  // Has this been circling? His last three messages all about himself, none asking for anything.
  const lastYours = thread.turns.filter((t) => t.who === 'You').slice(-3).map((t) => t.text);
  const circling = lastYours.length >= 3 && lastYours.every((t) => ABOUT_ME.test(t) && !ASKS.test(t));

  // What time it is for him, and what he's done here so far.
  // And that the game itself has just changed and restarted, when it has.
  const now = [nowForPrompt(thread.turns, started), reloadForPrompt(readReload(ctx.repo), thread.turns, started)].filter(Boolean).join('\n\n');
  const marks = marksOf(thread.turns);
  // Who his choices have been making him, and what he could have said this time.
  const movesBefore = movesOf(thread.turns, skills);
  const offered = thread.options;

  let seq = thread.turns.length;
  const mine = said ? addTurn(db, thread.id, seq++, { who: 'You', text: said, check }) : null;
  keep = (text) => void addTurn(db, thread.id, seq++, { who: 'You', text });
  early.forEach(keep);
  early = null;

  // Think first: what's going on, what's true, the answer. Then, from that, who speaks.
  // The opening and a crisis have Volition alone; a check has the checked skill first.
  const fixed = opening || (!!said && CRISIS.test(said));
  const forced = check ? [ranking.find((r) => r.id === check!.id)!] : [];
  // Out of morale, Volition steadies him; out of health, Endurance does.
  const steady = spent ? ranking.find((r) => r.id === (spent === 'morale' ? 'volition' : 'endurance'))! : null;
  if (steady && steady.id !== check?.id) forced.push(steady);
  const drawn = chooseSpeakers(ranking, me, { message: said, opening, check });
  const spokeLately = recentVoices(thread.turns);
  const tune = { level: me.levelOf, weight: (id: string) => me.weightOf('skills', id) };
  // The believers with a stake in this turn: their skills can speak too, unless he's turned them off.
  const turnNo = thread.turns.filter((t) => t.who === 'You').length + 1;
  const believers = fixed ? [] : dealBeliefs(thread.id, turnNo).filter((b) => tune.weight(b.skill.id) > 0);
  const shortlisted = fixed ? drawn : shortlist(ranking, drawn, forced, spokeLately, tune);
  const candidates = [...shortlisted, ...ranking.filter((r) => believers.some((b) => b.skill.id === r.id) && !shortlisted.some((c) => c.id === r.id))];
  const thoughtOptions = thoughtRanking
    .filter((r) => r.weight > 0 && r.score > 0.3)
    .sort((a, b) => b.score * 0.25 ** b.recent * b.weight - a.score * 0.25 ** a.recent * a.weight)
    .slice(0, 4);
  let speakers = drawn;
  let closest = fixed ? null : drawThought(thoughtRanking);
  let plan: string | null = null;
  const told: { id: string; who: string; text: string }[] = []; // what was said while it worked
  // The shapes dealt for this turn: one to play with, one quiet; the plan says which it is.
  const play = dealShape(SHAPES_PLAY, thread.id, turnNo);
  const quiet = dealShape(SHAPES_QUIET, thread.id, turnNo);
  // How the game's skills talk to each other, closest to this moment: examples for THE EXCHANGE.
  const runs = said && !opening ? await deps.meaning.runsFor(about) : [];
  const runsPrompt = runsForPrompt(runs);
  // The kinds of moment in the game nearest to this one; the plan says which it really is.
  const bits = loadBits(ctx.gameDb);
  const near = said && !fixed ? await deps.meaning.situationsFor(said) : [];
  if (said && !opening) {
    const cast = fixed
      ? `This turn's speaker: ${drawn.map((sp) => sp.name).join(', ')}.`
      : castAsk(candidates, ctx.init().cards, forced, thoughtOptions.map((r) => r.t), spokeLately, tune);
    // It says what it's doing in the voice of whichever skill it picks: on the page at once,
    // and spoken in that skill's own voice as soon as that's made.
    const { cast: voiceLines } = ctx.init();
    const tell = (text: string, as?: string) => {
      const shown = unbracket(text);
      if (!shown || NEVER_SAY.test(shown)) return;
      const by = skills.find((s) => s.name.toLowerCase() === String(as ?? '').trim().toLowerCase() && candidates.some((c) => c.id === s.id)) ?? skills.find((s) => s.id === (told.at(-1)?.id ?? drawn[0].id))!;
      const id = randomUUID();
      told.push({ id: by.id, who: by.name, text: shown });
      emit({ type: 'told', id, text: shown, who: { id: by.id, name: by.name, cls: ATTR_CLASS[by.attribute] }, job: false });
      if (!streamed) return;
      let sent = false;
      const send = (url: string) => { if (!sent) emit({ type: 'toldAudio', id, url }); sent = true; };
      ctx.voice.speak(by.name, shown, clipsFor(voiceLines.get(by.id)!, shown), null, send).then(send, (e: unknown) => ctx.voice.log(`${by.name}, saying what it's doing: ${message(e)}`));
    };
    const live = fixed ? null : { steered: STEERED, tell, steer: () => { const w = waiting; waiting = []; return w; } };
    plan = await thinkItThrough(ctx, { live, words, onThought: () => { if (!fixed) talkOnly(false); }, thread, message: said, memories, cabinetNow: cabinetLines, cast, shapes: fixed ? '' : [shapesForPlan(play, quiet), beliefsForPlan(believers), FLOOR_PLAN].filter(Boolean).join('\n\n'), ledger: ledgerForPlan(thread.ledger), runs: runsPrompt, now, situations: fixed ? '' : situationsForPlan(near, bits), callback: fixed ? '' : callbackForPlan(callback(marks, turnNo)), choices: fixed ? '' : choicesForPlan(said, offered, movesBefore), settled: settledForPrompt(thread.settled), lost, circling, asked }, emit, timing);
    if (plan) console.log(`[life] plan: ${plan.replace(/\s+/g, ' ').slice(0, 300)}`);
    const chose = plan && !fixed ? parseCast(plan, candidates, forced, thoughtOptions.map((r) => r.t)) : null;
    if (chose) {
      speakers = chose.speakers;
      closest = chose.thought ? (thoughtRanking.find((r) => r.id === chose.thought!.id) ?? null) : null;
    }
  }
  asked ||= steers.some((t) => ASKS.test(t) || ORDERS.test(t));
  const together = !fixed && speakers.length > 1;
  const jobsOut = bySpeaker(plan, 'THE JOBS', speakers.map((s) => s.name)).size > 0;
  if (together) talkOnly(jobsOut);
  else steering.open(null);
  const thinking = closest ? (closest.held && cabinet.his(closest.t).problem ? cabinet.his(closest.t) : closest.t) : null;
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
  // First the scenes of the situation it named, then the closest by meaning.
  const situation = fixed ? null : situationIn(plan, near);
  const whole = (c: number) => conversationText(ctx.gameDb, c);
  const same = await situationScenes(situation, bits, skills.map((s) => s.name), whole);
  const matched = [...same, ...(await deps.meaning.scenesFor(reading || about)).filter((s) => !same.some((x) => x.conv === s.conv))].slice(0, 3);
  // With the ledger's: the reference scenes this thread has been following come back.
  const scenes = scenesWithLedger(matched, thread.ledger);
  // Each whole, raw, with every conversation it leads to (cast/conversation.ts).
  const fullText = await fullScenes(scenes, whole, SCENE_TOKENS * 4);
  const scenesPrompt = scenesForPrompt(scenes, fullText);
  timing.push({ label: 'Finding scenes from the game like this one', ms: Date.now() - scenesAt, detail: `${scenes.length ? scenes.map((x) => x.title).join('; ') : 'none (no local model)'} · ${Math.round(scenesPrompt.length / 4).toLocaleString()} tokens of game dialogue` });
  // The ledger: this turn's matches come in, and the beat it hits goes to the scene it follows.
  const ledger = updateLedger(thread.ledger, matched, plan ? beatOf(sectionOf(plan, 'THE BEAT'), sectionOf(plan, "WHAT HE'S REALLY ASKING")) : '', turnNo);
  db.prepare('update threads set ledger = ? where id = ?').run(JSON.stringify(ledger), thread.id);
  // What this turn settled is kept with the thread, and what's new goes in his notes, which
  // every turn's thinking reads, in any thread.
  const { settled, added } = plan ? updateSettled(thread.settled, plan, turnNo) : { settled: thread.settled, added: [] as string[] };
  if (plan) db.prepare('update threads set settled = ? where id = ?').run(JSON.stringify(settled), thread.id);
  if (added.length) try { appendFileSync(ctx.file(REPO_FILES.notes), `${added.map((x) => `- ${x} (${new Date().toISOString().slice(0, 10)})`).join('\n')}\n`); } catch (e) { console.error('[life] notes failed:', message(e)); }

  // What this choice adds up to, now the plan has read it.
  const moves = said && !fixed ? [...movesBefore, moveIn(plan, said, turnNo, skills)] : movesBefore;
  const tipped = said && !fixed ? reckoning(moves) : null;

  // What this thread has been saying lately, so the voices don't repeat themselves.
  const spoke = thread.turns.filter((t) => t.who !== 'You' && t.who !== 'Thought');
  const { phrases, tics } = overused(spoke.slice(-40).map((t) => t.text));
  const ownLately = names
    .map((n) => {
      const own = spoke.filter((t) => t.who === n).slice(-3).map((t) => `  · ${t.text.slice(0, 100)}`);
      return own.length ? `${n} lately:\n${own.join('\n')}` : '';
    })
    .filter(Boolean);
  // A direct question or request gets a straight answer first, then the turn's shape.
  const direct = !!said && (DIRECT.test(said.replace(/["“”()]/g, '').trim()) || asked);
  // A real passive check for each speaker chosen; a failure is written as the skill misfiring.
  const stakes = await deps.meaning.stakesOf(about);
  const passives = passiveChecks(speakers, check, stakes, me.levelOf);
  // How it's played. A crisis is always quiet, and so is the turn after he couldn't follow one.
  const tone = (fixed && !opening) || lost ? 'quiet' : toneOf(plan, stakes);
  const shape = names.length < 2 ? dealShape(SHAPES_ONE, thread.id, turnNo) : tone === 'quiet' ? quiet : play;
  // The transcript behind this round: each voice's own last lines, the round so far and the
  // dialogue's recent past, dated -- so a line is about now and can still look back.
  const past = pastForPrompt(voicePast(readTranscript(ctx.repo, thread.id), names, turnNo));
  const brief = turnBrief({
    opening, names, lately, check, spent, planned: !!plan, told, message: words() || null, ranking, speakers, cards: ctx.init().cards, passives, levelOf: me.levelOf, meaning,
    thinking, thinkingEvidence: closest?.evidence ?? [], lost, circling, direct, tone, lines: shape.lines, ownLately, phrases, tics,
    stats: ctx.init().stats, raised: me.raised(), skills, pairs: pairsFor(ctx.root, names), memories, cabinetNow: cabinetLines, asked, scenes: scenesPrompt, past, marks: marksForPrompt(marksOf(thread.turns.concat(said ? [{ who: 'You', text: said, check }] : []))),
  });
  const messages: ChatMessage[] = [
    { role: 'system', content: prefixOf(ctx).text },
    ...storySoFar(thread.summary),
    ...recentHistory(thread.turns.slice(thread.summaryUpTo + 1)),
  ];
  if (said) messages.push(...[said, ...steers.filter((t) => !together || !waiting.includes(t))].map((content): ChatMessage => ({ role: 'user', content })));
  // Those speaking bring every line they have in the game, unless the prefix holds them all.
  if (!FULL_PROMPT) messages.push({ role: 'system', content: speakersLines(ctx.init().cast, speakers.map((s) => s.id)) });
  messages.push({ role: 'system', content: brief });
  let shownPlan: string | null = null;
  if (plan) {
    // Who the plan is for, so the page can put each one's picture by its point, and the
    // scenes the writer follows, under it, so you can see how the turn was shaped.
    const planWho = speakerList(speakers, thinking, clsOf);
    const shown = scenes.length ? `${plan}\n${scenesShown(scenes, fullText, ledger, sceneOutline)}` : plan;
    shownPlan = shown;
    emit({ type: 'plan', text: shown, who: planWho });
    // What this turn settled, announced as it's written into the ledger.
    if (added.length) emit({ type: 'remembered', items: added });
    if (mine != null) db.prepare('update turns set plan = ?, planWho = ? where id = ?').run(shown, JSON.stringify(planWho), mine);
    const settledText = settledForPrompt(settled);
    messages.push({ role: 'system', content: `${settledText ? `${settledText}\n\n` : ''}${runsPrompt ? `${runsPrompt}\n\n` : ''}${PERFORM_PLAN}\n\n${plan}` });
  }
  // Last, nearest the writing: how to play it.
  const taken = tone === 'play' ? beliefsIn(plan, believers, speakers.map((s) => s.id)) : [];
  // These are only the opening lines: after them the floor is open, and each voice decides for
  // itself whether to come back, and with how much (floor.ts).
  if (!fixed && speakers.length > 1) messages.push({ role: 'system', content: "HOW LONG EACH LINE IS: nothing sets it but what that voice has to say this time. One with a real thought follows it to its end, up to 90 words; a jab is three. These lines OPEN the talk. After them each voice hears the others and decides for itself whether to come back in, so don't close it, sum it up or tie it off: leave something said that somebody would have to answer." });
  // He wants it fought out: the opening is each one's case, not the voices on themselves.
  if (!fixed && bySpeaker(plan, 'THE CASES', speakers.map((s) => s.name)).size > 1) messages.push({ role: 'system', content: "HE WANTS THIS FOUGHT OUT. The subject is what HE should do, and THE CASES in the plan say what each voice stands for. Each opening line puts its own case, as a thing he could do, in its own way, and goes for the one before it on its merits. As loud, rude and flamboyant as he asked for. Never about the voices, who won last time, this argument, the game or its code." });
  messages.push({ role: 'system', content: delivery({ tone, shape, bits: bits[shape.id] ?? [], politics: politics(taken, bits), situation: [situationForWriter(situation, bits), check && !check.success ? failureForWriter(bits) : ''].filter(Boolean).join('\n\n'), now, choices: said && !fixed ? choicesForWriter(moves, offered, skills, speakers.map((s) => s.id)) : '', replies: repliesForWriter({ seed: thread.id, turnNo, quiet: tone === 'quiet', asked, tipped: !!tipped, bits }), spoke: spoke.slice(-40).map((t) => t.text), direct, voices: names.length }) });
  console.log(`[life] played: ${tone}, ${shape.id}${situation ? `, ${situation.id}` : ''}${taken.map((b) => `, ${b.id}`).join('')}${moves.at(-1)?.self ? `; being ${moves.at(-1)!.self!.id}${tipped ? ' (the reckoning)' : ''}` : ''}`);

  // Each line is shown and starts being spoken as soon as it's written, while SubQ writes the next.
  // A line that sends him to bed or puts it off never reaches him, unless he raised it.
  const restful = (fixed && !opening) || raisedRest(said);
  const tidy = (text: string) => (restful ? text : withoutNags(text));
  const speaker = createSpeaker(deps, { tidy, threadId: thread.id, seq, turn: turnNo, thinking, passives, check, streamed, emit, timing });
  keep = speaker.heard;
  unsay = speaker.unsay;
  const { reply, out } = await writeLines(ctx, messages, { plan, asked, emit, timing, onLine: (l) => { if (!shut) speaker.say(l); }, linesMust: fixed });
  // Then the floor is open: each voice is an agent of its own (room.ts), hears what was said and
  // decides for itself whether it comes in, to whom, how long it takes, and whether to go and
  // look something up or do something first. Written while the lines before
  // are being spoken, so there's no waiting for it.
  // If the writer sent no lines that could be said, they open the talk themselves.
  let room: Room | null = null;
  let offer = (): void => {}; // your options, once they're worked out
  if (!steering.over && (together || (!fixed && !speaker.voices.length))) {
    room = await openRoom({
      ctx, speakers, names, speaker, turns: thread.turns, about: words() || about, steering, steered: waiting, heard, again: () => offer(), plan: shownPlan ?? plan, asked, now, tone, emit, timing,
      failed: (id) => passives.get(id)?.success === false || (check?.id === id && !check.success),
      call: guardSends(ctx.tools, thread.turns, words),
      onPlan: (p) => { if (mine != null) db.prepare('update turns set plan = ? where id = ?').run(p, mine); },
    });
  }
  seq = speaker.seq();
  const { voices, spoken } = speaker;
  // Never only options, as if that were an answer.
  if (!voices.length) throw new Error('none of the voices got a line out; your message is saved and back in the box, send it again');
  if (voices.length) me.saidRaised();

  const fresh = toOptions(reply.options ?? [], skills, me.levelOf, { marks: marksOf(thread.turns.concat(said ? [{ who: 'You', text: said, check }] : [])), standing: standingOdds(moves), restful, errands: asked || tipped ? 1 : 0 });
  if (!fresh.length) console.error(`[life] no options in reply (finish: ${out.finish}):`, out.text.slice(-400));
  // Checks he just failed come back too, shut until that skill is higher.
  const options = withRetries(fresh, currentThread(db, cabinet.list()).turns);
  db.prepare('update threads set options = ? where id = ?').run(JSON.stringify(options), thread.id);
  offer = () => emit({ type: 'options', options });
  if (!room?.talking()) offer(); // else once they've answered him
  ctx.init().lastPrompt = out.usage?.largest || out.usage?.prompt_tokens || null;
  const played = currentThread(db, cabinet.list());
  emit({ type: 'context', context: contextNow(ctx, played) });
  // The thought the writer offers, or the one that spoke now and has spoken here lately: it keeps coming back.
  const keepsBack = closest && !closest.held && (recent.get(closest.id) ?? 0) >= 1 ? closest.id : '';
  const settledThoughts = settleThoughts(deps, { internalized, offeredId: tipped && !cabinet.rows().some((r) => r.thoughtId === tipped.self.id) ? tipped.self.id : String(reply.thought || keepsBack), earned: !!tipped, threadId: thread.id, seq });
  seq = speaker.seq(settledThoughts.seq);
  // The thoughts take in what he's just said, while the voices are made. One that came or
  // finished is told once it's his, but never keeps his next reply waiting on it.
  const shaping = inBackground(cabinet.own.shape());

  const task = mine != null ? taskOf(plan) : null;
  if (task) emit({ type: 'task', title: task.title });
  // What the turn earned, said on the page: the experience, and a level when it tips over.
  const after = me.progress();
  if (after.xp > before.xp) {
    const gain: Gain = { xp: after.xp - before.xp, up: after.earned - before.earned };
    emit({ type: 'gain', gain });
  }

  const u = out.usage;
  await Promise.all(spoken); // each line's audio follows its text down the same stream
  const total = Date.now() - started;
  const untimed = uncovered(timing, total);
  if (untimed > 300) timing.push({ label: 'Unaccounted for', ms: untimed, at: 0, detail: 'time no step above covers' });
  emit({ type: 'timing', total, steps: timing });
  if (mine != null) try { db.prepare('update turns set timing = ? where id = ?').run(JSON.stringify({ total, steps: timing }), mine); } catch {}
  const sum = (f: (x: TimingStep) => boolean) => timing.filter(f).reduce((n, x) => n + x.ms, 0);
  console.log(`[life] timing: ${(total / 1000).toFixed(1)}s in all; SubQ ${(sum((x) => x.label.startsWith('SubQ')) / 1000).toFixed(1)}s over ${timing.filter((x) => x.label.startsWith('SubQ')).length} rounds; lookups ${(sum((x) => x.label.startsWith('Lookup')) / 1000).toFixed(1)}s; messages ${(sum((x) => x.label.startsWith('Searching')) / 1000).toFixed(1)}s; last voice ready ${(Math.max(0, ...timing.filter((x) => x.voice).map((x) => x.ms)) / 1000).toFixed(1)}s after the first line`);
  console.log(`[life] turn: ${voices.length} voices + ${options.length} options in ${((Date.now() - started) / 1000).toFixed(1)}s, ${(u.prompt_tokens ?? 0).toLocaleString()} prompt tokens (${(u.prompt_tokens_details?.cached_tokens ?? 0).toLocaleString()} cached)`);
  if (settledThoughts.waiting()) await Promise.race([shaping, new Promise((ok) => setTimeout(ok, THOUGHT_WAIT))]);
  settledThoughts.tell(emit);
  // He's still hearing it: he can cut in until the last line, and they answer him.
  await room?.stay();
  // Enough of it said: the older lines are folded away while you read.
  if (played.id === thread.id) void inBackground(compact(ctx, played)).catch((e: unknown) => console.error('[life] compaction failed:', message(e)));
  return { voices, check, options, ranking };
}

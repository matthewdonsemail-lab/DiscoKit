// One turn of the game, from your pick to the next options, as it plays on screen.
// The server streams events (lifeGame.js): the roll, the skills weighed, each voice the
// moment it's written, its audio when spoken, thoughts, then options. They play in order
// through a reveal queue: each line waits for its voice, then its text and voice arrive
// together and it speaks through before the next. Click or Space moves on sooner.
import { logReady } from './log';
import { onboarding } from '~/store/onboardingSlice';
import type { PlanWho } from '~/store/gameSlice';
import type { AppStore } from '~/store';
import { character } from '~/store/characterSlice';
import { game, type Check, type Option, type Segment, type ContextInfo, type TimingStep } from '~/store/gameSlice';
import * as sound from './audio';
import { speakLine, loadLine, stopLine, lineSounding } from './audio';
import { setMood, pulse, setSkill, setHue, setThermal, showChosen, showMedia } from './prism';
import type { Media } from './mediaPaths';
import { burst, clearTint } from './checkfx';
import { stripSpin, stripRest } from './strip';
import { readTime } from './rules';
import { follow, showLine } from './follow';
import { readTurn } from './turnStream';

// From the beats: the pick, a held pause with the portrait up, then the result.
const RESULT_AFTER = 1300;
// A line waits for its voice, however long that takes to make: they're made one at a time, so
// the last of a turn can be over a minute behind its words. The server says so if one fails;
// this is only for a voice that never comes and never fails.
const VOICE_GRACE = 300000;

type Voice = { skill: string; id: string; cls: string; check: string; text: string; portrait?: string | null };
type Thought = { id: string; name: string; text: string; effects: string[] };
type Event =
  | { type: 'error'; error: string }
  | { type: 'needLog' }
  | { type: 'check'; check: Check }
  | { type: 'thinking'; stage: 'ranked'; ranking: { id: string; name: string; cls: string; score: number }[]; speakers: { id: string; name: string; cls: string }[]; thoughts?: { id: string; thoughtId: string; name: string; cls: string; score: number; held: boolean }[] }
  | { type: 'thinking'; stage: 'remembered'; count: number }
  | { type: 'thinking'; stage: 'writing' }
  | { type: 'voice'; voice: Voice }
  | { type: 'audio'; index: number; url: string | null; error?: string }
  | { type: 'thought'; stage: string; thought: Thought }
  | { type: 'options'; options: Option[] }
  | { type: 'context'; context: ContextInfo }
  | { type: 'task'; title: string }
  | { type: 'gain'; gain: { xp: number; up: number } }
  | { type: 'timing'; total: number; steps: TimingStep[] }
  | { type: 'thinking'; stage: 'waiting'; ms: number }
  | { type: 'thinking'; stage: 'planning' }
  | { type: 'plan'; text: string; who?: PlanWho[] }
  | { type: 'remembered'; items: string[] }
  | { type: 'tool'; stage: 'call'; id: string; name: string; args?: Record<string, unknown>; what: string; doing?: string; who?: PlanWho }
  | { type: 'tool'; stage: 'result'; id: string; name: string; result: string; size: number; media?: Media[]; who?: PlanWho }
  | { type: 'told'; id: string; text: string; who: PlanWho; job: boolean }
  | { type: 'toldAudio'; id: string; url: string }
  | { type: 'steered'; text: string }
  | { type: 'cut'; heard: number }
  | { type: 'back'; who: PlanWho }
  | { type: 'work'; text: string; who: PlanWho };

// This page, so the server can say which screen a turn is being played on; and the turns it has
// picked up from another (lib/screens.ts).
export const PAGE = Math.random().toString(36).slice(2);
export const followed = new Set<string>();
// Following a turn played on another screen: that one is heard, this one only shows it.
let hushed = false;
const play: typeof sound.play = async (...a) => { if (!hushed) await sound.play(...a); };
const playSkill: typeof sound.playSkill = async (...a) => { if (!hushed) await sound.playSkill(...a); };
const playThought: typeof sound.playThought = async (...a) => { if (!hushed) await sound.playThought(...a); };
export const sounding = () => goingBack || lineSounding();

// ---- the reveal queue: steps one after another, each held for a while ----
// A line someone says can wait on CONTINUE, like the game: it shows with the line, pressing it
// cuts the voice and moves on, and once the line's said it waits there until you press it, or
// until the options are ready (they take its place, as the game's choice does).
// CONTINUE is greyed until what comes next is ready: the next line written and its voice
// made, or the options; it says what it's waiting on, and a press while it's grey does nothing.
type Step = { fn: (step: Step) => void | Promise<void>; ms: number; instant: boolean; cont: boolean; ready?: () => boolean; who?: { name: string; id: string }; line?: number; choice?: boolean; gone?: boolean };
const reveal: Step[] = [];
let revealing: Promise<void> | null = null;
let skipHold: (() => void) | null = null;
let skipSpeech: (() => void) | null = null;
let continueShown: ((on: boolean, waitingOn: Waiting | null) => void) | null = null; // set by the turn: shows or hides CONTINUE
let waitsOnContinue = () => false; // the pace setting, read by the turn
let autoAfter = (): number | null => null; // Auto pace: move on this long after the voice ends
let countdown: ((at: number | null) => void) | null = null; // shows CONTINUE's countdown
export const AUTO_AFTER = 7000;
let pressed = false;
let showing = false; // CONTINUE is on screen
let stepWaits = false; // the step running now waits on CONTINUE
// You've gone back to hear a line, or to read on from one: what's coming waits for that to
// end, so nothing new talks over it.
let goingBack = false;
// And it doesn't start by itself after: once you've gone back during a turn, whatever's next
// waits on CONTINUE (or Space), whatever the pace.
let live = false; // a turn is playing
let turns = 0; // the newest turn: an older one still finishing doesn't end it
let held = false;
let pending: Step | null = null; // the step that's waiting for that
// You cut in on them talking: they stop, and nothing more is said until it's known who answers.
// Set by the turn that's playing.
let paused = false;
let cutter: ((text: string) => Promise<CutIn>) | null = null;
const whilePaused = async () => { while (paused) await new Promise((ok) => setTimeout(ok, 40)); };
async function backWithUs(step: Step) {
  while (goingBack || held) {
    if (held && pending !== step) {
      pending = step;
      setContinue(true);
    }
    await new Promise((ok) => setTimeout(ok, 80));
  }
  if (pending !== step) return;
  pending = null;
  pressed = false; // that press brought this up; it doesn't also move on from it
  setContinue(false);
}
// The line is on screen: CONTINUE comes up with it, unless the options are already waiting
// (the last line before a choice leads straight into it, like the game's).
const lineShown = () => { if (stepWaits && !reveal[0]?.instant) setContinue(true); };
// What CONTINUE is waiting on (and whose portrait to show), or null when it's ready.
export type Waiting = { text: string; id: string | null };
// The voices off doing something while the others talk, by who. CONTINUE names the newest.
const away = new Map<string, Waiting>();
const waitingOn = (): Waiting | null => {
  const next = pending ?? reveal[0];
  if (!next) return [...away.values()].at(-1) ?? { text: 'The voices are still writing…', id: null };
  if (next.instant || !next.ready || next.ready()) return null;
  return { text: `${next.who?.name ?? 'The next voice'} is clearing its throat…`, id: next.who?.id ?? null };
};
let watch: ReturnType<typeof setInterval> | null = null;
let lastWait: string | null | undefined;
const setContinue = (on: boolean) => {
  showing = on;
  if (watch) clearInterval(watch);
  watch = null;
  lastWait = undefined;
  if (!on) return void continueShown?.(false, null);
  const update = () => {
    const w = waitingOn();
    const k = w ? `${w.id}|${w.text}` : null;
    if (k !== lastWait) {
      lastWait = k;
      continueShown?.(true, w);
    }
  };
  update();
  watch = setInterval(update, 120);
};

function enqueue(fn: Step['fn'], ms = 0, instant = false, cont = false, ready?: () => boolean, who?: Step['who'], what: Pick<Step, 'line' | 'choice'> = {}) {
  reveal.push({ fn, ms, instant, cont, ready, who, ...what });
  revealing ??= pump();
  return revealing;
}
async function pump() {
  while (reveal.length) {
    if (paused) { await whilePaused(); continue; }
    const step = reveal.shift()!;
    const { fn, ms, cont } = step;
    if (ms && !cont && !step.instant) await backWithUs(step); // a line waits by itself, once its voice is ready
    const waits = cont && waitsOnContinue();
    pressed = false;
    stepWaits = waits;
    await fn(step); // a step may wait (a voice speaking its line)
    const start = performance.now();
    if (!step.gone && !(waits && pressed)) {
      const auto = waits ? autoAfter() : null;
      let readySince: number | null = null;
      await new Promise<void>((done) => {
        let over = false; // skipped: its clock stops with it
        const ok = () => { over = true; done(); };
        skipHold = ok;
        const tick = () => {
          if (over) return;
          if (goingBack || held) {
            if (readySince != null) countdown?.(null);
            readySince = null;
            if (!goingBack && reveal[0]?.instant) return ok(); // your choices make no sound
            if (held && !showing && !reveal[0]?.instant) setContinue(true);
            return void setTimeout(tick, 80);
          }
          // Options don't wait on the last line: they appear the moment it's shown fully.
          if (reveal[0]?.instant || (!waits && performance.now() - start >= ms)) return ok();
          // Auto: once the voice has ended and what's next is ready, it counts down and goes on.
          if (auto != null && showing) {
            if (waitingOn()) {
              if (readySince != null) countdown?.(null);
              readySince = null;
            } else {
              if (readySince == null) {
                readySince = performance.now();
                countdown?.(readySince);
              }
              if (performance.now() - readySince >= auto) {
                play('continue');
                return ok();
              }
            }
          }
          setTimeout(tick, 80);
        };
        tick();
      });
    }
    skipHold = null;
    stepWaits = false;
    if (showing) setContinue(false);
  }
  revealing = null;
}

// Click, Space or CONTINUE: move on now. true if there was something to skip.
export function skip(onward = false): boolean {
  // A line you went back to hear: this only stops it. The next press goes on, or CONTINUE
  // itself (onward).
  if (goingBack) {
    stopReplay();
    if (!onward) return true;
  }
  if (showing && waitingOn()) return true; // greyed: what comes next isn't ready, so nothing
  const any = !!(skipHold || skipSpeech || pending);
  held = false;
  if (any && showing) play('continue');
  if (any) follow(); // moving on: to whatever's next
  pressed = true;
  if (skipSpeech) stopLine(); // cutting a voice stops it, even if the next line has none
  skipHold?.();
  skipSpeech?.();
  return any;
}
export const speaking = () => !!skipSpeech;

// ---- going back: a line heard again, or read on from ----
// One at a time, the newest winning. The painting takes the line's colour while it's heard,
// and goes back once it's done, if no turn is running.
let run = 0;
type Spoken = { key: number; text: string; audio?: string | null; cls?: string; id?: string };

// Stop whatever is being said, for good: a line you went back to, or the turn's own.
export function stopReplay(store?: AppStore) {
  if (live && store) held = true;
  run++;
  goingBack = false;
  stopLine();
  if (store && !store.getState().game.busy) setThermal(false);
}

function begin(): number {
  stopLine();
  goingBack = true;
  held = live;
  return ++run;
}
function end(store: AppStore, mine: number) {
  if (mine !== run) return;
  goingBack = false;
  if (!store.getState().game.busy) setThermal(false);
}
function face(store: AppStore, l: Spoken) {
  store.dispatch(game.setCursor(l.key));
  setHue(l.cls ?? '');
  showSpeaker(store, l.id, l.cls ?? '');
  setThermal(true);
}

export function hearLine(store: AppStore, l: Spoken) {
  const mine = begin();
  face(store, l);
  void (l.audio ? speakLine(l.audio) : Promise.resolve()).finally(() => end(store, mine));
}

// Click a line to hear it; click it again while it's being said to stop it.
export function clickLine(store: AppStore, l: Spoken) {
  const { cursor, lines } = store.getState().game;
  const said = cursor ?? lines.findLast((x) => x.kind === 'voice')?.key;
  if (said === l.key && lineSounding()) return stopReplay(store);
  hearLine(store, l);
}

// "/": whatever's being said stops, and the latest turn plays from its first line, in order to
// its last (one with no voice is up for the time it takes to read). "/" again starts it over;
// Space or Esc stops it. While the next turn is still being written, it's the one before.
export async function playTurn(store: AppStore): Promise<void> {
  const { lines } = store.getState().game;
  const last = lines.findLastIndex((l) => l.kind === 'voice');
  if (last < 0) return;
  const from = lines.slice(0, last).findLastIndex((l) => l.kind === 'you');
  const voices = lines.slice(from + 1, last + 1).filter((l) => l.kind === 'voice');
  const mine = begin();
  for (const l of voices) {
    face(store, l);
    showLine(l.key);
    if (l.audio) await speakLine(l.audio);
    else await new Promise((ok) => setTimeout(ok, readTime(l.text)));
    if (mine !== run) return;
    await new Promise((ok) => setTimeout(ok, 450)); // a breath between lines
    if (mine !== run) return;
  }
  end(store, mine);
}

// The arrow keys: step back or on through the spoken lines, each heard as it's picked. Left
// while the newest is being said goes to the one before it; right on the newest is CONTINUE.
export function stepLine(store: AppStore, dir: -1 | 1): boolean {
  const { lines, cursor } = store.getState().game;
  const voices = lines.filter((l) => l.kind === 'voice');
  if (!voices.length) return false;
  const at = cursor == null ? voices.length - 1 : voices.findIndex((l) => l.key === cursor);
  const to = cursor == null && dir < 0 && !lineSounding() ? at : at + dir;
  if (to >= voices.length) {
    store.dispatch(game.setCursor(null));
    return skip(true);
  }
  const l = voices[Math.max(0, to)];
  hearLine(store, l);
  showLine(l.key);
  return true;
}

// ---- the turn ----
// What a tool call is doing, in plain words, from the tool and what it ran.
export function toolLabel(name: string, what: string) {
  if (name === 'web_search') return 'searching the web';
  if (name === 'web_read') return 'reading a page';
  if (name === 'read') return 'reading a file';
  if (name === 'write' || name === 'edit') return 'changing a file';
  if (name === 'reload') return 'checking the change before reloading';
  if (/\blog search\b/.test(what)) return 'searching your messages';
  if (/\bsqlite3\b/.test(what)) return 'reading a database';
  if (/\bgh\b/.test(what)) return 'checking GitHub';
  if (/\bgit\b/.test(what)) return 'reading the history';
  if (/\b(cat|head|tail|sed|awk)\b/.test(what)) return 'reading your files';
  return 'looking through your files';
}
const named = (list: { name: string; cls: string }[]): Segment[] =>
  list.flatMap((x, i) => [...(i === 0 ? [] : [{ text: i === list.length - 1 ? ' and ' : ', ' }]), { text: x.name, cls: x.cls }]);

export function showSpeaker(store: AppStore, id: string | undefined, cls: string) {
  if (!id) return; // a thought shows its own picture, from the Thought Cabinet
  store.dispatch(game.setPortrait({ id, cls }));
  setSkill(id, cls);
}

function showRoll(store: AppStore, c: Check) {
  stripRest();
  play('lamp');
  // The shader haze over the whole screen; a CSS glow only without WebGL.
  const hazed = burst(c.success);
  store.dispatch(game.showRoll({ check: c, glow: !hazed }));
  // The banner expands in, holds, then it all fades out.
  setTimeout(() => store.dispatch(game.rollOut()), 2600);
  setTimeout(() => store.dispatch(game.showRoll(null)), 3300);
}

// Said while they're still at it: true once whoever is working has it. It comes onto the page
// with the turn's own events, on every screen.
export async function steer(text: string, heard?: number): Promise<boolean> {
  try {
    const res = await fetch('/api/turn', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ say: text, heard }) });
    return res.ok && !!((await res.json()) as { taken?: boolean } | null)?.taken;
  } catch {
    return false;
  }
}

// Said while a turn is going. taken: whoever is working, or talking, has it, and answers. later:
// nobody can take it yet, so it waits for them to finish. Else it's a turn of its own, at once:
// the one that was playing has ended where you cut in, which the new one is told (cut).
export type CutIn = 'taken' | 'later' | { id: string; heard: number };
export const cutIn = async (text: string): Promise<CutIn> => (cutter ? cutter(text) : (await steer(text)) ? 'taken' : 'later');

// What's said while the work is being done, spoken as it comes. One at a time, only the newest
// waiting: an older one is old news. The first line of the talk waits for the one being said.
let telling: Promise<void> | null = null;
let nextTold: string | null = null;
const TELL_MOST = 9000; // the longest that line waits
function sayTold(url: string) {
  nextTold = url;
  telling ??= (async () => {
    while (nextTold) {
      const now = nextTold;
      nextTold = null;
      if (goingBack || lineSounding()) break; // you, or a line, have the floor
      await speakLine(now);
    }
    nextTold = null;
    telling = null;
  })();
}

// true once it's been answered; false if it never was, so what you said isn't lost.
export async function runTurn(store: AppStore, body: { say?: string; option?: Option; opening?: boolean; reload?: string; cut?: { id: string; heard: number } }, { resume = false, quiet = false, id = '' } = {}): Promise<boolean> {
  const { dispatch } = store;
  if (store.getState().game.busy) return false;
  // No log to read your life from: the sign-in opens instead, and nothing is sent.
  if (!resume && !(await logReady(store))) return false;
  const o = body.option;
  if (id) followed.add(id);
  hushed = quiet;
  stopReplay(); // anything you'd gone back to hear
  live = true;
  held = false;
  const mine = ++turns;
  let failed = false;
  let heardBack = false;
  let begun = false; // the server has it: whatever happens to the connection, it's being done
  let yours: number | null = null; // your line's key
  follow();
  clearTint(); // the last result's tint fades as you pick again
  const pickedAt = performance.now();
  if (o?.skill && o.id) showSpeaker(store, o.id, o.cls ?? ''); // the beats: portrait up 0.1 s after the pick
  if (o?.skill) stripSpin();
  dispatch(game.turnStarted());
  continueShown = (on, waiting) => dispatch(game.showContinue({ on, waiting }));
  waitsOnContinue = () => !quiet && store.getState().settings.pace !== 'flow';
  autoAfter = () => (store.getState().settings.pace === 'auto' ? AUTO_AFTER : null);
  countdown = (at) => dispatch(game.setAutoAt(at == null ? null : Date.now()));
  setThermal(true); // the painting goes thermal for the turn, and back once it's over
  if (!body.opening && !body.reload) dispatch(game.addLine({ dim: true, line: o?.skill ? { kind: 'you', text: o.text, check: { skill: o.skill, difficulty: o.difficulty!, target: o.target!, cls: o.cls! }, greyed: true } : { kind: 'you', text: body.say ?? o?.text ?? '', greyed: true } }));
  if (body.say && !body.opening) yours = store.getState().game.lines.at(-1)!.key;
  setMood('thinking');

  // While they write: keys strike now and then, quieter than your own typing.
  let keys: ReturnType<typeof setTimeout> | null = null;
  const keysOff = () => { if (keys) clearTimeout(keys); keys = null; };
  const keysOn = () => {
    keysOff();
    const strike = () => { play('type', { volume: 0.35 }); keys = setTimeout(strike, 180 + Math.random() * 650); };
    keys = setTimeout(strike, 400);
  };
  away.clear();
  const stage = (segs: Segment[], sound: 'line' | null = 'line') => {
    dispatch(game.thinkStage(segs));
    if (sound) play(sound, { volume: 0.5 });
  };

  // Each voice's audio may come before or after its turn to show.
  const audio: (string | null | undefined)[] = [];
  const arrived: ((u: string | null) => void)[] = [];
  const playable: boolean[] = []; // there's enough of it here to start on
  const lineKeys: number[] = [];
  const ready = (i: number) =>
    audio[i] !== undefined
      ? Promise.resolve(audio[i] ?? null)
      : new Promise<string | null>((ok) => {
          arrived[i] = ok;
        });
  let voices = 0;
  const writtenAt: number[] = []; // when each line was written, for its voice's grace period
  let onScreen = -1; // the newest line on screen
  let noCredits = false;
  // What the wait was like from here: until the first line spoke, and any silence after it.
  let firstHeard = 0, silence = 0, speaking = 0;
  let speakers: { id: string; name: string; cls: string }[] = [];
  let shownCalls = 0; // lookups already shown in the thinking tree

  // ---- you cut in ----
  // What you hadn't heard yet was never said: it comes off the page and out of the queue, and so
  // do the options, which come again once you've been answered.
  const gone = new Set<number>();
  let turnId = id;
  let left = false; // you've gone on to a turn of your own: this one is over here
  let cutAt = 0; // lines heard at the last cut
  let sawCut: (() => void) | null = null;
  const drop = (heard: number) => {
    cutAt = heard;
    for (let i = heard; i < voices; i++) {
      gone.add(i);
      if (lineKeys[i]) dispatch(game.removeLine(lineKeys[i]));
      arrived[i]?.(null); // one waiting for its voice waits no longer
    }
    onScreen = Math.min(onScreen, heard - 1);
    const kept = reveal.filter((s) => !s.choice && !(s.line != null && gone.has(s.line)));
    reveal.splice(0, reveal.length, ...kept);
  };
  cutter = async (text) => {
    // Nobody has said anything yet: it goes to whoever is working.
    if (onScreen < 0 || !turnId) return (await steer(text)) ? 'taken' : 'later';
    const heard = onScreen + 1;
    // They stop where they are.
    paused = true;
    held = false;
    stopReplay();
    skipSpeech?.();
    skipHold?.();
    setContinue(false);
    const seen = new Promise<void>((ok) => (sawCut = ok));
    try {
      if (await steer(text, heard)) {
        await Promise.race([seen, new Promise((ok) => setTimeout(ok, 4000))]);
        return 'taken';
      }
      left = true;
      keysOff();
      drop(heard);
      // What else this turn had to show (what it settled, what it earned) goes up at once.
      for (const s of reveal.splice(0)) void s.fn(s);
      dispatch(game.turnEnded());
      return { id: turnId, heard };
    } finally {
      sawCut = null;
      paused = false;
    }
  };

  // A picture, video or sound turned up: the newest it made, or the first it found, burns into
  // the painting while they carry on.
  const surface = (media: Media[] | undefined) => { if (media?.length) showMedia(media[0]); };
  const handle = (ev: Event) => {
    if (left) return;
    // The server found no log after all (signed out meanwhile): ask again.
    heardBack = true;
    if (ev.type === 'needLog') {
      failed = true;
      return void dispatch(onboarding.needLog());
    }
    if (ev.type === 'error') {
      failed = true;
      dispatch(game.addLine({ line: { kind: 'note', text: `Something went wrong: ${ev.error}` } }));
      return;
    }
    if (ev.type === 'thinking') {
      if (ev.stage === 'ranked') {
        speakers = ev.speakers;
        showChosen(ev.speakers); // the chosen ones come into the painting now, not one by one later
        const on = new Set(ev.speakers.map((x) => x.id));
        dispatch(game.thinkFaces(ev.ranking.map((r) => ({ ...r, on: on.has(r.id) }))));
        dispatch(game.thinkThoughts((ev.thoughts ?? []).map((r) => ({ ...r, on: on.has(r.id) }))));
        dispatch(game.thinkPhase(`Chose ${ev.speakers.length} of ${ev.ranking.length} skills for what's going on`));
        // A beat; then the ones chosen for what's going on step forward.
        setTimeout(() => {
          dispatch(game.thinkLight());
          play('voice', { volume: 0.6 });
          pulse(0.45, ev.speakers[0]?.cls);
          stage([...named(ev.speakers), { text: ev.speakers.length > 1 ? ' step forward. The others listen.' : ' steps forward. The others listen.' }], null);
        }, 900);
      }
      if (ev.stage === 'planning') {
        dispatch(game.thinkPhase('Thinking it through, plainly'));
        stage([{ text: 'Working out what is true before anyone speaks…' }]);
      }
      if (ev.stage === 'waiting') dispatch(game.thinkPhase(`SubQ's per-minute limit: waiting ${Math.ceil(ev.ms / 1000)}s`));
      if (ev.stage === 'remembered') dispatch(game.thinkPhase(ev.count ? `Found ${ev.count} of your messages about it` : 'No messages of yours matched it'));
      if (ev.stage === 'remembered') stage([{ text: ev.count ? `Turning over ${ev.count} of your messages about this…` : 'Nothing in your messages about this. Going on instinct…' }]);
      if (ev.stage === 'writing') {
        dispatch(game.thinkPhase('SubQ is writing the lines'));
        setMood('writing');
        dispatch(game.thinkWriting());
        stage([...named(speakers), { text: speakers.length > 1 ? ' are finding the words…' : ' is finding the words…' }]);
        keysOn();
      }
      return;
    }
    // Said out loud while it's worked on: onto the page at once, over the steps it's about.
    if (ev.type === 'told') {
      const { id, text, who } = ev;
      if (ev.job) dispatch(game.jobStarted({ id, name: 'tell', what: '', doing: text, result: '', said: true, who }));
      else {
        dispatch(game.thinkToolCall({ id, name: 'tell', what: '', doing: text, result: '', said: who }));
        showSpeaker(store, who.id, who.cls);
        play('voice', { volume: 0.5 });
      }
      return;
    }
    if (ev.type === 'toldAudio') {
      if (!quiet && !resume && !voices) sayTold(ev.url);
      return;
    }
    if (ev.type === 'cut') {
      drop(ev.heard);
      return void sawCut?.();
    }
    // You, while they were at it: they have it. After the lines you'd heard, on a screen that
    // hasn't got that far.
    if (ev.type === 'steered') {
      const up = () => {
        dispatch(game.steered(ev.text));
        if (!cutAt) return;
        setMood('thinking');
        stage([{ text: 'They stop, and turn to you…' }]);
      };
      if (onScreen + 1 < cutAt) return void enqueue(up);
      return up();
    }
    // A tool call: said in the thinking line as it goes out, its answer kept for the turn.
    // A voice's own: it went off to do something while the others talk. Up the moment it happens
    // (components/game/Steps.tsx), never behind CONTINUE.
    if (ev.type === 'tool' && ev.who) {
      const { who, id } = ev;
      if (ev.stage === 'call') {
        away.set(who.id, { text: `${who.name} is still on it…`, id: who.id });
        dispatch(game.jobStarted({ id, name: ev.name, args: ev.args, what: ev.what, doing: ev.doing || toolLabel(ev.name, ev.what), who, at: Date.now() }));
        return void play('line', { volume: 0.3 });
      }
      surface(ev.media);
      return void dispatch(game.jobDone({ id, result: ev.result || '(nothing came back)', size: ev.size, media: ev.media, now: Date.now() }));
    }
    if (ev.type === 'back') {
      away.delete(ev.who.id);
      return void dispatch(game.jobBack(ev.who.id));
    }
    if (ev.type === 'work') return void dispatch(game.addLine({ line: { kind: 'made', who: ev.who, text: ev.text } }));
    if (ev.type === 'tool') {
      if (ev.stage === 'call') {
        // Never a blank step: the server's words, else worked out here from the call.
        const raw = ev.what as unknown;
        const what = typeof raw === 'string' ? raw : String((raw as { what?: string })?.what ?? '');
        const doing = (ev.doing || (raw as { doing?: string })?.doing || toolLabel(ev.name, what)).replace(/^./, (c) => c.toUpperCase());
        dispatch(game.thinkToolCall({ id: ev.id, name: ev.name, args: ev.args, what, doing, at: Date.now() }));
        play('line', { volume: 0.3 });
      } else {
        surface(ev.media);
        dispatch(game.thinkToolResult({ id: ev.id, result: ev.result, size: ev.size, media: ev.media, now: Date.now() }));
        dispatch(game.thinkPhase('Reading what came back'));
      }
      return;
    }
    if (ev.type === 'context') return void dispatch(game.setContext(ev.context));
    // Where the time went: folded at the very end of the turn, after its last line.
    if (ev.type === 'plan') {
      // The lookups made while thinking go inside the thinking tree, as its first branch.
      const calls = (store.getState().game.think?.tools ?? []).map((c) => ({ ...c }));
      shownCalls = calls.length;
      dispatch(game.thinkPlanned());
      return void enqueue(() => { dispatch(game.addLine({ line: { kind: 'plan', text: ev.text, who: ev.who ?? [], calls } })); }, 0);
    }
    // Something settled this turn: announced, card and sound, as it goes into the ledger.
    if (ev.type === 'remembered') {
      return void enqueue(() => {
        dispatch(game.addLine({ line: { kind: 'remembered', items: ev.items } }));
        play('remember');
        play('rememberInk', { delay: 0.22 });
        pulse(0.6, '#d9b26b');
      }, 1800);
    }
    // Something to do, floated as the game does, and kept in the journal.
    if (ev.type === 'task') return void enqueue(() => { dispatch(game.notify({ kind: 'task', title: 'Task gained:', text: ev.title })); }, 0);
    // What it earned, floating over the screen once the last line is said.
    if (ev.type === 'gain') {
      const { gain } = ev;
      return void enqueue(async () => {
        const s = await fetch('/api/stats').then((r) => r.json()).catch(() => null);
        if (s) dispatch(character.setStats(s));
        dispatch(game.notify({ kind: 'experience', title: 'Gained experience', text: `+${gain.xp}XP` }));
        if (gain.up) dispatch(game.notify({ kind: 'level', title: 'Level up!', text: `+${gain.up} skill ${gain.up === 1 ? 'point' : 'points'}` }));
      }, 0);
    }
    if (ev.type === 'timing') return void enqueue(() => {
      // Picked up after a reload, there's no telling how long it had been.
      const heard: TimingStep[] = resume || !firstHeard ? [] : [
        { label: 'From sending to the first voice', ms: firstHeard, page: true },
        { label: 'Silence while a later voice was still being made', ms: silence, page: true },
        { label: 'The voices speaking', ms: speaking, page: true },
      ];
      dispatch(game.addLine({ line: { kind: 'timing', total: ev.total, steps: [...ev.steps, ...heard] } }));
      if (heard.length) void fetch('/api/turn', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ steps: heard }) }).catch(() => {});
    }, 0);
    if (ev.type === 'check') {
      const c = ev.check;
      const hold = Math.max(0, pickedAt + RESULT_AFTER - performance.now());
      enqueue(() => {
        play('roll');
        setMood('check');
        setTimeout(() => {
          showRoll(store, c);
          play(c.success ? 'success' : 'failure');
          pulse(1, c.success ? '#3fbf8a' : '#e0612a');
          setTimeout(() => setMood('thinking'), 1800);
        }, hold);
      }, hold + 2600);
      return;
    }
    if (ev.type === 'voice') {
      const v = ev.voice;
      const i = voices++;
      writtenAt[i] = performance.now();
      // What was looked up goes into the turn once, just before its first line.
      const looked = store.getState().game.think?.tools ?? [];
      if (i === 0 && looked.length > shownCalls) {
        dispatch(game.addLine({ line: { kind: 'context', calls: looked.slice(shownCalls).map((c) => ({ ...c })) } })); // only ones the plan's tree didn't show
        dispatch(game.thinkPlanned()); // in the thread now, so not in the live tree as well
      }
      enqueue(async (step) => {
        keysOff();
        // Until its voice is ready the line waits, and the block says who's about to speak.
        let url: string | null | undefined = audio[i];
        const waitedFrom = performance.now();
        if (quiet) url = null; // heard where it's being played
        else if (url === undefined) {
          dispatch(game.thinkVoicing(v.id));
          stage([{ text: v.skill, cls: v.cls }, { text: ' clears its throat…' }], null);
          const left = Math.max(0, VOICE_GRACE - (performance.now() - writtenAt[i]));
          url = await Promise.race([ready(i), new Promise<null>((ok) => setTimeout(() => ok(null), left))]);
          dispatch(game.thinkVoicing(null));
        }
        if (url) await loadLine(url, true); // so the text and the sound start together
        if (i > 0) silence += performance.now() - waitedFrom;
        if (telling) await Promise.race([telling, new Promise((ok) => setTimeout(ok, TELL_MOST))]);
        await backWithUs(step);
        await whilePaused();
        // You cut in before it was said.
        if (gone.has(i)) return void (step.gone = true);
        pressed = false; // a click while it waited doesn't count as CONTINUE
        const cut = new Promise<true>((ok) => (skipSpeech = () => ok(true)));
        // Then the line and its voice together, and the painting answers it.
        setMood('speaking');
        setHue(v.cls); // the thermogram takes their colour, thoughts included
        pulse(0.7, v.cls);
        showSpeaker(store, v.id, v.cls);
        const rolled = v.id === o?.id && !!o?.skill; // a check you rolled already had its sound
        dispatch(game.thinkSpoke());
        dispatch(game.addLine({ dim: true, line: { kind: 'voice', who: v.skill, id: v.id, cls: v.cls, check: v.check, text: v.text, audio: url || audio[i] || null } }));
        lineKeys[i] = store.getState().game.lines.at(-1)!.key;
        onScreen = i;
        // The line is up: the status says who has the floor, not who was clearing their throat.
        stage([{ text: v.skill, cls: v.cls }, { text: ' has the floor.' }], null);
        lineShown();
        play('voice');
        play('line', { delay: 0.12 });
        // Its passive check, heard like the game's: an accent if it passes, a tsk if not,
        // with the game's success or failure sting under it, a little softer than a check you rolled.
        if (!rolled && /: Success/.test(v.check)) { play('success', { volume: 0.6 }); play('passivePass', { delay: 0.05 }); }
        if (!rolled && /: Failure/.test(v.check)) { play('failure', { volume: 0.6 }); play('passiveFail', { delay: 0.05 }); }
        playSkill(v.skill); // the skill's own sound from the game, where it has one
        firstHeard ||= performance.now() - pickedAt;
        const spokeFrom = performance.now();
        const said = url ? await Promise.race([speakLine(url), cut]) : false;
        if (!said) await Promise.race([new Promise((ok) => setTimeout(ok, quiet ? 900 : readTime(v.text))), cut]); // no voice: time to read it
        speaking += performance.now() - spokeFrom;
        skipSpeech = null;
      }, 500, false, true, () => quiet || audio[i] === null || playable[i] || performance.now() - writtenAt[i] > VOICE_GRACE, { name: v.skill, id: v.id }, { line: i }); // a breath after it's spoken, or CONTINUE; ready once its voice can play
      return;
    }
    if (ev.type === 'audio') {
      // Inworld out of credits: said once, and the lines carry on without a voice.
      if (!ev.url && /402|credits/i.test(ev.error ?? '') && !noCredits) {
        noCredits = true;
        dispatch(game.addLine({ line: { kind: 'note', text: 'Inworld is out of credits, so these lines come without a voice until credits are added.' } }));
      }
      audio[ev.index] = ev.url;
      if (ev.url && !quiet) void loadLine(ev.url).finally(() => { playable[ev.index] = true; });
      if (ev.url && lineKeys[ev.index]) dispatch(game.setLineAudio({ key: lineKeys[ev.index], audio: ev.url }));
      arrived[ev.index]?.(ev.url);
      // A voice that came after its line was already up: if that's still the newest line and
      // nothing else is speaking, it plays now, by itself. CONTINUE (or Space) cuts it.
      if (!quiet && ev.url && lineKeys[ev.index] && ev.index === onScreen && !lineSounding() && !goingBack && !held) {
        // While the line's own reading time is still running, its cut already stops this; once
        // it's waiting on CONTINUE, this voice gets a cut of its own.
        if (skipSpeech) void speakLine(ev.url);
        else {
          const cut = new Promise<boolean>((ok) => (skipSpeech = () => ok(true)));
          const mine = skipSpeech;
          void Promise.race([speakLine(ev.url), cut]).finally(() => { if (skipSpeech === mine) skipSpeech = null; });
        }
      }
      return;
    }
    if (ev.type === 'thought') {
      const t = ev.thought;
      enqueue(() => {
        dispatch(game.addLine({ line: { kind: 'thought', stage: ev.stage, name: t.name, text: t.text ?? '', effects: t.effects ?? [] } }));
        playThought(t.id);
        pulse(0.8, '#cfe8e2');
        // The cabinet's icon lights up while a thought waits for a slot, and a level may have moved.
        void fetch('/api/stats').then((r) => r.json()).then((s) => { if (s) dispatch(character.setStats(s)); }).catch(() => {});
      }, 2600);
      return;
    }
    if (ev.type === 'options') {
      const options = ev.options ?? [];
      enqueue(() => {
        live = held = false;
        dispatch(game.turnEnded());
        dispatch(game.setOptions(options));
        if (options.some((x) => x.skill)) play('checkAhead'); // a check among them: the moment slows
        // It's all been said: they needn't wait in case you cut in.
        if (!quiet && turnId) void fetch('/api/turn', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ done: turnId }) }).catch(() => {});
      }, 0, true, false, undefined, undefined, { choice: true });
    }
  };

  try {
    // A turn picked up after a reload replays from its start, then carries on live.
    const res = resume ? await fetch('/api/turn', { cache: 'no-store' }) : await fetch('/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, page: PAGE }) });
    begun = res.headers.has('X-Turn');
    turnId = res.headers.get('X-Turn') ?? turnId;
    await readTurn(res, (e) => handle(e as Event), { open: (id, after) => fetch(`/api/turn?id=${id}&after=${after}`, { cache: 'no-store' }) });
    // Picked up just as it finished: it's all saved, so it's read back from there.
    if (resume && !quiet && !heardBack) location.reload();
    if (!left) await enqueue(() => { keysOff(); if (mine === turns) dispatch(game.turnEnded()); }, 0, true);
  } catch (e) {
    if (!left) failed = !begun; // begun, what you said isn't put back in the box: sent again, it'd be done twice
    if (!quiet && !left) dispatch(game.addLine({ line: { kind: 'note', text: `Something went wrong: ${(e as Error).message}` } }));
  } finally {
    keysOff();
    if (mine === turns && !left) {
      cutter = null;
      hushed = false;
      live = held = false;
      dispatch(game.turnEnded());
      stripRest(); // never left spinning if no result came
      setMood('idle');
      setThermal(false);
    }
    // A roll or a thought may have moved your levels, health or morale.
    void fetch('/api/stats').then((r) => r.json()).then((s) => { if (s) dispatch(character.setStats(s)); }).catch(() => {});
  }
  // Never answered: your line comes off the page, as it goes back in the box to send again.
  const lost = failed && !voices;
  if (lost && !resume && yours != null) dispatch(game.removeLine(yours));
  return !lost;
}

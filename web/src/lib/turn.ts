// One turn of the game, from your pick to the next options, as it plays on screen.
// The server streams events (lifeGame.js): the roll, the skills weighed, each voice the
// moment it's written, its audio when spoken, thoughts, then options. They play in order
// through a reveal queue: each line waits for its voice, then its text and voice arrive
// together and it speaks through before the next. Click or Space moves on sooner.
import { logReady } from './log';
import { onboarding } from '~/store/onboardingSlice';
import type { PlanWho } from '~/store/gameSlice';
import type { AppStore } from '~/store';
import { game, type Check, type Option, type Segment, type ContextInfo, type TimingStep } from '~/store/gameSlice';
import { play, speakLine, stopLine, lineSounding, playThought, playSkill } from './audio';
import { setMood, pulse, setSkill, setHue, setThermal, showChosen } from './prism';
import { burst, clearTint } from './checkfx';
import { stripSpin, stripRest } from './strip';
import { readTime } from './rules';

// From the beats: the pick, a held pause with the portrait up, then the result.
const RESULT_AFTER = 1300;
// A line waits this long for its voice (a new skill's first can wait on Inworld's 2 clones a minute).
const AUDIO_WAIT = 90000;
// A line waits at most this long for its voice (from when it was written); after that it
// shows without one, and the voice is put on it when it comes (click the line to hear it).
const VOICE_GRACE = 15000;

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
  | { type: 'timing'; total: number; steps: TimingStep[] }
  | { type: 'thinking'; stage: 'compacting' }
  | { type: 'thinking'; stage: 'waiting'; ms: number }
  | { type: 'thinking'; stage: 'planning' }
  | { type: 'plan'; text: string; who?: PlanWho[] }
  | { type: 'remembered'; items: string[] }
  | { type: 'tool'; stage: 'call'; id: string; name: string; what: string; doing?: string }
  | { type: 'tool'; stage: 'result'; id: string; name: string; result: string; size: number };

// ---- the reveal queue: steps one after another, each held for a while ----
// A line someone says can wait on CONTINUE, like the game: it shows with the line, pressing it
// cuts the voice and moves on, and once the line's said it waits there until you press it, or
// until the options are ready (they take its place, as the game's choice does).
// CONTINUE is greyed until what comes next is ready: the next line written and its voice
// made, or the options; it says what it's waiting on, and a press while it's grey does nothing.
type Step = { fn: () => void | Promise<void>; ms: number; instant: boolean; cont: boolean; ready?: () => boolean; who?: { name: string; id: string } };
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
// The line is on screen: CONTINUE comes up with it, unless the options are already waiting
// (the last line before a choice leads straight into it, like the game's).
const lineShown = () => { if (stepWaits && !reveal[0]?.instant) setContinue(true); };
// What CONTINUE is waiting on (and whose portrait to show), or null when it's ready.
export type Waiting = { text: string; id: string | null };
const waitingOn = (): Waiting | null => {
  const next = reveal[0];
  if (!next) return { text: 'The voices are still writing…', id: null };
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

function enqueue(fn: Step['fn'], ms = 0, instant = false, cont = false, ready?: () => boolean, who?: Step['who']) {
  reveal.push({ fn, ms, instant, cont, ready, who });
  revealing ??= pump();
  return revealing;
}
async function pump() {
  while (reveal.length) {
    const { fn, ms, cont } = reveal.shift()!;
    const waits = cont && waitsOnContinue();
    pressed = false;
    stepWaits = waits;
    await fn(); // a step may wait (a voice speaking its line)
    const start = performance.now();
    if (!(waits && pressed)) {
      const auto = waits ? autoAfter() : null;
      let readySince: number | null = null;
      await new Promise<void>((ok) => {
        skipHold = ok;
        const tick = () => {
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
export function skip(): boolean {
  if (showing && waitingOn()) return true; // greyed: what comes next isn't ready, so nothing
  const any = !!(skipHold || skipSpeech);
  if (any && showing) play('continue');
  pressed = true;
  if (skipSpeech) stopLine(); // cutting a voice stops it, even if the next line has none
  skipHold?.();
  skipSpeech?.();
  return any;
}
export const speaking = () => !!skipSpeech;

// Hear a line again: its voice, the painting in its colour, its portrait up. The newest
// replay wins; the painting goes back once it's done, if no turn is running.
let replaying = 0;
export function hearLine(store: AppStore, l: { audio?: string | null; cls?: string; id?: string }) {
  if (!l.audio) return;
  stopLine();
  setHue(l.cls ?? '');
  showSpeaker(store, l.id, l.cls ?? '');
  setThermal(true);
  const mine = ++replaying;
  void speakLine(l.audio).finally(() => {
    if (mine === replaying && !store.getState().game.busy) setThermal(false);
  });
}

// "/": the latest turn again from its first line, each line picked and heard in order (one
// with no voice is shown for the time it takes to read). "/" again, an arrow key or Escape
// stops it; it doesn't run while a turn is being played.
let replayRun = 0;
export const stopReplay = () => { replayRun++; stopLine(); };
export async function playFromTop(store: AppStore): Promise<void> {
  const { lines, busy } = store.getState().game;
  if (busy) return;
  const mine = ++replayRun;
  const lastYou = lines.map((l) => l.kind).lastIndexOf('you');
  const voices = lines.slice(lastYou + 1).filter((l) => l.kind === 'voice');
  for (const l of voices) {
    if (mine !== replayRun || store.getState().game.busy) return;
    store.dispatch(game.setCursor(l.key));
    document.querySelector(`.column [data-key="${l.key}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (l.kind !== 'voice') continue;
    stopLine();
    setHue(l.cls ?? '');
    showSpeaker(store, l.id, l.cls ?? '');
    setThermal(true);
    if (l.audio) await speakLine(l.audio);
    else await new Promise((ok) => setTimeout(ok, readTime(l.text)));
    if (mine === replayRun) await new Promise((ok) => setTimeout(ok, 450)); // a breath between lines
  }
  if (mine === replayRun && !store.getState().game.busy) setThermal(false);
}

// The arrow keys: step back or on through the spoken lines, each heard as it's picked. Right
// on the newest line is CONTINUE (when it's ready).
export function stepLine(store: AppStore, dir: -1 | 1): boolean {
  replayRun++; // stepping stops a replay from the top
  const { lines, cursor } = store.getState().game;
  const voices = lines.filter((l) => l.kind === 'voice');
  if (!voices.length) return false;
  const at = cursor == null ? voices.length - 1 : voices.findIndex((l) => l.key === cursor);
  const to = cursor == null && dir < 0 ? voices.length - 1 : at + dir;
  if (to >= voices.length) {
    store.dispatch(game.setCursor(null));
    return skip();
  }
  const l = voices[Math.max(0, to)];
  store.dispatch(game.setCursor(l.key));
  document.querySelector(`.column [data-key="${l.key}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  if (l.kind === 'voice') hearLine(store, l);
  return true;
}

// ---- the turn ----
// What a tool call is doing, in plain words, from the tool and what it ran.
export function toolLabel(name: string, what: string) {
  if (name === 'web_search') return 'searching the web';
  if (name === 'web_read') return 'reading a page';
  if (name === 'read') return 'reading a file';
  if (name === 'write' || name === 'edit') return 'making a note';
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

export async function runTurn(store: AppStore, body: { say?: string; option?: Option; opening?: boolean }, { resume = false } = {}) {
  const { dispatch } = store;
  if (store.getState().game.busy) return;
  // No log to read your life from: the sign-in opens instead, and nothing is sent.
  if (!resume && !(await logReady(store))) return;
  const o = body.option;
  clearTint(); // the last result's tint fades as you pick again
  const pickedAt = performance.now();
  if (o?.skill && o.id) showSpeaker(store, o.id, o.cls ?? ''); // the beats: portrait up 0.1 s after the pick
  if (o?.skill) stripSpin();
  dispatch(game.turnStarted());
  continueShown = (on, waiting) => dispatch(game.showContinue({ on, waiting }));
  waitsOnContinue = () => store.getState().settings.pace !== 'flow';
  autoAfter = () => (store.getState().settings.pace === 'auto' ? AUTO_AFTER : null);
  countdown = (at) => dispatch(game.setAutoAt(at == null ? null : Date.now()));
  setThermal(true); // the painting goes thermal for the turn, and back once it's over
  if (!body.opening) dispatch(game.addLine({ dim: true, line: o?.skill ? { kind: 'you', text: o.text, check: { skill: o.skill, difficulty: o.difficulty!, target: o.target!, cls: o.cls! }, greyed: true } : { kind: 'you', text: body.say ?? o?.text ?? '', greyed: true } }));
  setMood('thinking');

  // While they write: keys strike now and then, quieter than your own typing.
  let keys: ReturnType<typeof setTimeout> | null = null;
  const keysOff = () => { if (keys) clearTimeout(keys); keys = null; };
  const keysOn = () => {
    keysOff();
    const strike = () => { play('type', { volume: 0.35 }); keys = setTimeout(strike, 180 + Math.random() * 650); };
    keys = setTimeout(strike, 400);
  };
  const stage = (segs: Segment[], sound: 'line' | null = 'line') => {
    dispatch(game.thinkStage(segs));
    if (sound) play(sound, { volume: 0.5 });
  };

  // Each voice's audio may come before or after its turn to show.
  const audio: (string | null | undefined)[] = [];
  const arrived: ((u: string | null) => void)[] = [];
  const lineKeys: number[] = [];
  const ready = (i: number) =>
    audio[i] !== undefined
      ? Promise.resolve(audio[i] ?? null)
      : new Promise<string | null>((ok) => {
          arrived[i] = ok;
          setTimeout(() => ok(null), AUDIO_WAIT);
        });
  let voices = 0;
  const writtenAt: number[] = []; // when each line was written, for its voice's grace period
  let onScreen = -1; // the newest line on screen
  let noCredits = false;
  let speakers: { id: string; name: string; cls: string }[] = [];
  let shownCalls = 0; // lookups already shown in the thinking tree

  const handle = (ev: Event) => {
    // The server found no log after all (signed out meanwhile): ask again.
    if (ev.type === 'needLog') return void dispatch(onboarding.needLog());
    if (ev.type === 'error') {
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
      if (ev.stage === 'compacting') {
        stage([{ text: 'Folding the older turns into a summary, to keep the context small…' }]);
        dispatch(game.thinkPhase('Compacting the thread'));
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
    // A tool call: said in the thinking line as it goes out, its answer kept for the turn.
    if (ev.type === 'tool') {
      if (ev.stage === 'call') {
        // Never a blank step: the server's words, else worked out here from the call.
        const raw = ev.what as unknown;
        const what = typeof raw === 'string' ? raw : String((raw as { what?: string })?.what ?? '');
        const doing = (ev.doing || (raw as { doing?: string })?.doing || toolLabel(ev.name, what)).replace(/^./, (c) => c.toUpperCase());
        dispatch(game.thinkToolCall({ id: ev.id, name: ev.name, what, doing }));
        const n = (store.getState().game.think?.tools ?? []).length;
        dispatch(game.thinkPhase(`Looking it up (${n} ${n === 1 ? 'lookup' : 'lookups'} so far)`));
        stage([{ text: `${doing}…` }]); // what's actually happening, plainly
      } else {
        dispatch(game.thinkToolResult({ id: ev.id, result: ev.result, size: ev.size }));
        const n = (store.getState().game.think?.tools ?? []).length;
        dispatch(game.thinkPhase(`Looked up ${n} ${n === 1 ? 'thing' : 'things'} · SubQ is reading what came back`));
      }
      return;
    }
    if (ev.type === 'context') return void dispatch(game.setContext(ev.context));
    // Where the time went: folded at the very end of the turn, after its last line.
    if (ev.type === 'plan') {
      // The lookups made while thinking go inside the thinking tree, as its first branch.
      const calls = (store.getState().game.think?.tools ?? []).map((c) => ({ ...c }));
      shownCalls = calls.length;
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
    if (ev.type === 'timing') return void enqueue(() => { dispatch(game.addLine({ line: { kind: 'timing', total: ev.total, steps: ev.steps } })); }, 0);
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
      if (i === 0 && looked.length > shownCalls) dispatch(game.addLine({ line: { kind: 'context', calls: looked.slice(shownCalls).map((c) => ({ ...c })) } })); // only ones the plan's tree didn't show
      enqueue(async () => {
        keysOff();
        const cut = new Promise<'cut'>((ok) => (skipSpeech = () => ok('cut')));
        // Until its voice is ready the line waits, and the block says who's about to speak.
        let url: string | null | 'cut' | undefined = audio[i];
        if (url === undefined) {
          dispatch(game.thinkVoicing(v.id));
          stage([{ text: v.skill, cls: v.cls }, { text: ' clears its throat…' }], null);
          const left = Math.max(0, VOICE_GRACE - (performance.now() - writtenAt[i]));
          url = await Promise.race([ready(i), cut, new Promise<null>((ok) => setTimeout(() => ok(null), left))]);
          dispatch(game.thinkVoicing(null));
          // A click while it waited brings the line up without its voice; it doesn't also
          // count as CONTINUE, so the line still waits for you.
          pressed = false;
        }
        // Then the line and its voice together, and the painting answers it.
        setMood('speaking');
        setHue(v.cls); // the thermogram takes their colour, thoughts included
        pulse(0.7, v.cls);
        showSpeaker(store, v.id, v.cls);
        const rolled = v.id === o?.id && !!o?.skill; // a check you rolled already had its sound
        dispatch(game.thinkSpoke());
        dispatch(game.addLine({ dim: true, line: { kind: 'voice', who: v.skill, id: v.id, cls: v.cls, check: v.check, text: v.text, audio: url && url !== 'cut' ? url : null } }));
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
        if (url && url !== 'cut') await Promise.race([speakLine(url), cut]);
        else if (!url) await Promise.race([new Promise((ok) => setTimeout(ok, readTime(v.text))), cut]); // no voice: time to read it
        skipSpeech = null;
      }, 500, false, true, () => audio[i] !== undefined || performance.now() - writtenAt[i] > VOICE_GRACE, { name: v.skill, id: v.id }); // a breath after it's spoken, or CONTINUE; ready once its voice is
      return;
    }
    if (ev.type === 'audio') {
      // Inworld out of credits: said once, and the lines carry on without a voice.
      if (!ev.url && /402|credits/i.test(ev.error ?? '') && !noCredits) {
        noCredits = true;
        dispatch(game.addLine({ line: { kind: 'note', text: 'Inworld is out of credits, so these lines come without a voice until credits are added.' } }));
      }
      audio[ev.index] = ev.url;
      if (ev.url && lineKeys[ev.index]) dispatch(game.setLineAudio({ key: lineKeys[ev.index], audio: ev.url }));
      arrived[ev.index]?.(ev.url);
      // A voice that came after its line was already up: if that's still the newest line and
      // nothing else is speaking, it plays now, by itself. CONTINUE (or Space) cuts it.
      if (ev.url && lineKeys[ev.index] && ev.index === onScreen && !lineSounding()) {
        // While the line's own reading time is still running, its cut already stops this; once
        // it's waiting on CONTINUE, this voice gets a cut of its own.
        if (skipSpeech) void speakLine(ev.url);
        else {
          const cut = new Promise<void>((ok) => (skipSpeech = ok));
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
      }, 2600);
      return;
    }
    if (ev.type === 'options') {
      const options = ev.options ?? [];
      enqueue(() => {
        dispatch(game.turnEnded());
        dispatch(game.setOptions(options));
        if (options.some((x) => x.skill)) play('checkAhead'); // a check among them: the moment slows
      }, 0, true);
    }
  };

  try {
    // A turn picked up after a reload replays from its start, then carries on live.
    const res = resume ? await fetch('/api/turn', { cache: 'no-store' }) : await fetch('/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const raw = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (raw) handle(JSON.parse(raw));
      }
    }
    await enqueue(() => { keysOff(); dispatch(game.turnEnded()); }, 0, true);
  } catch (e) {
    dispatch(game.addLine({ line: { kind: 'note', text: `Something went wrong: ${(e as Error).message}` } }));
  } finally {
    dispatch(game.turnEnded());
    stripRest(); // never left spinning if no result came
    keysOff();
    setMood('idle');
    setThermal(false);
  }
}

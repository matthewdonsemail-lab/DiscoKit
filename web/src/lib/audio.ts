// Sound, from your own sfx/Sound Effects folder (served at /assets/sfx/). Browsers only
// allow sound after a click or key press, so everything waits for that.
// Four buses into the master: ambience, interaction effects, spoken lines and your music.
// Volumes and mute live in the store (settingsSlice); AudioSync applies them here.

import { STATIC_SITE } from './demo/flag';
import { fewAtOnce } from './fewAtOnce';
import { createSoundLevels, type Levels } from './soundLevels';

type SetName =
  | 'type' | 'line' | 'voice' | 'hover' | 'pick' | 'roll' | 'success' | 'failure' | 'restart'
  | 'tick' | 'lamp' | 'passivePass' | 'passiveFail' | 'continue' | 'checkAhead' | 'remember' | 'rememberInk'
  | 'experience' | 'levelUp' | 'taskGained' | 'taskDone' | 'journal' | 'page' | 'accept'
  | 'open' | 'close' | 'fold' | 'pointUp' | 'pointDown' | 'reloading' | 'reloaded' | 'reloadedRing';

const SETS: Record<SetName, string[]> = {
  type: ['soona-type-01', 'soona-type-02', 'soona-type-03', 'soona-type-04', 'soona-type-05', 'soona-type-06'],
  line: ['evrarts-typewriter-03', 'evrarts-typewriter-04', 'evrarts-typewriter-05', 'evrarts-typewriter-06'],
  voice: ['swip-01', 'swip-02', 'swip-03'],
  hover: ['hover-small-02'],
  pick: ['snap-01'],
  roll: ['petanque-01', 'petanque-05'],
  success: ['horsehead-twist-success-01'],
  failure: ['horsehead-twist-fail-01', 'horsehead-twist-fail-02'],
  restart: ['door-close-01'],
  // The film strip ticking past while a check resolves (the video's clicks run 10 a second), and the switch on the result.
  tick: ['soona-type-01', 'soona-type-02', 'soona-type-03', 'soona-type-04', 'soona-type-05', 'soona-type-06'],
  lamp: ['orb-lamp-switch-01'],
  // A passive check said as a line speaks: a soft accent when it passes, a tsk when it doesn't.
  passivePass: ['hover-special-01'],
  passiveFail: ['tsk-01'],
  // Pressing CONTINUE: a small click, like the game's.
  continue: ['hover-general-01'],
  // The options hold a skill check: the moment slows before you choose.
  checkAhead: ['cutscene-slowdown-01'],
  // A fact written into the ledger: a snap, then the typewriter strikes it in.
  remember: ['finger-snap'],
  rememberInk: ['evrarts-typewriter-05'],
  // The floating notices; the journal's buckle, its pages, a task struck off; and the
  // character sheet's ACCEPT.
  experience: ['hover-special-01'],
  levelUp: ['horsehead-twist-success-01'],
  taskGained: ['evrarts-typewriter-05', 'evrarts-typewriter-06'],
  taskDone: ['finger-snap'],
  journal: ['buckle-01'],
  page: ['swip-01', 'swip-03'],
  accept: ['closed-door-01'],
  // The menus: a screen sweeping in and out, a row unfolding, a point spent and taken back.
  open: ['swip-02'],
  close: ['swip-03'],
  fold: ['cigarette-box-01'],
  pointUp: ['orb-lamp-switch-01'],
  pointDown: ['buckle-01'],
  // DiscoKit restarting on its own change: time slows to a stop, then runs back up and rings.
  reloading: ['cutscene-slowdown-01'],
  reloaded: ['cutscene-slowdown-revers-01'],
  reloadedRing: ['horsehead-twist-success-01'],
};
const VOLUME: Record<SetName, number> = {
  type: 0.25, line: 0.45, voice: 0.5, hover: 0.35, pick: 0.6, roll: 0.7, success: 0.7, failure: 0.7,
  restart: 0.6, tick: 0.4, lamp: 0.75, passivePass: 0.45, passiveFail: 0.5, continue: 0.4, checkAhead: 0.35, remember: 0.9, rememberInk: 0.8,
  experience: 0.6, levelUp: 0.7, taskGained: 0.8, taskDone: 0.7, journal: 0.6, page: 0.45, accept: 0.6,
  open: 0.5, close: 0.4, fold: 0.5, pointUp: 0.6, pointDown: 0.5,
  reloading: 0.7, reloaded: 0.7, reloadedRing: 0.8,
};

// Ambience: three long beds looping under everything, each slowly swelling and receding,
// plus distant one-off sounds at random gaps, placed left or right, muffled by distance.
const BEDS = [
  { name: 'source-tyrantdrone-01-01', volume: 0.1, swell: 0.045 },
  { name: 'cutscene-backloop-01', volume: 0.05, swell: 0.03 },
  { name: 'fishing-village-deep-noize-01', volume: 0.05, swell: 0.07 },
];
const DISTANT: { name: string; volume: number; slice?: number }[] = [
  { name: 'outsidetent-single-seagull-01', volume: 0.12, slice: 9 },
  { name: 'lands-end-ship-hooter-01', volume: 0.08 },
  { name: 'ship-hooter-01', volume: 0.07 },
  { name: 'kineema-radio-static', volume: 0.05 },
  { name: 'whirling2-radio-01', volume: 0.05, slice: 12 },
  { name: 'cunos-insects-01', volume: 0.07 },
  { name: 'kvalsund-crane-01', volume: 0.06 },
  { name: 'orb-secondhome-creak-01', volume: 0.1 },
  { name: 'lands-end-deep-signal-01', volume: 0.06 },
  { name: 'bridge-moving-01', volume: 0.05, slice: 8 },
  { name: 'seagullattack_seagulls', volume: 0.04, slice: 7 },
];

// A thought's own sound from the game's Thought Cabinet (thc-*), when it has one.
const THOUGHT_SOUNDS: Record<string, string> = {
  aces_low: 'thc-aces-low-01', apocalypse_cop: 'thc-apocalypse-cop-01', boring_cop: 'thc-boring-cop-01',
  the_bow_collector: 'thc-bow-collector-01', caustic_echo: 'thc-caustic-shadow-01',
  coach_physical_instrument: 'thc-coach-physical-instrument-01', guillaume_le_million: 'thc-guillaume-le-million',
  hobocop: 'thc-hobocop', radical_feminist_agenda: 'thc-radical-feminist-agenda',
  revacholian_nationhood: 'thc-revacholian-nationhood', sorry_cop: 'thc-sorry-cop-01',
  superstar_cop: 'thc-superstar-cop-01', white_mourning: 'thc-white-mourning-01',
};

// A skill's own sound from the game, under its line when it speaks (only the skills the game
// gave one): Electrochemistry's hits, Physical Instrument's weights, Pain Threshold's crack.
const SKILL_SOUNDS: Record<string, { names: string[]; volume: number }> = {
  Electrochemistry: { names: ['electrochem-speed-1', 'electrochem-speed-2', 'electrochem-speed-3', 'electrochem-gyr-1', 'electrochem-gyr-2', 'electrohem-smoking-1', 'electrohem-smoking-2'], volume: 0.35 },
  'Physical Instrument': { names: ['barbell-drops-01', 'barbell-drops-03'], volume: 0.22 },
  'Pain Threshold': { names: ['bone-crack'], volume: 0.3 },
};

export type Volumes = { master: number; ambience: number; effects: number; music: number };

type Engine = {
  ctx: AudioContext;
  out: GainNode;
  fx: GainNode;
  amb: GainNode;
  music: GainNode;
  dip: GainNode;
  musicTap: AnalyserNode;
  ambTap: AnalyserNode;
  voiceTap: AnalyserNode;
  buffers: Map<string, Promise<AudioBuffer | null>>;
};

let engine: Engine | null = null;
let volumes: Volumes = { master: 0.5, ambience: 0.35, effects: 0.6, music: 0.4 };
let muted = false;
let speaking: { stop(): void } | null = null;
let ambienceOn = false;

const LIVE_RATE = 44100;

// The engine, made on first use in the browser.
function e(): Engine | null {
  if (typeof window === 'undefined') return null;
  if (engine) return engine;
  // The rate the voices are made at: a line played as it arrives comes in many pieces, and
  // resampling each on its own would click where they meet.
  const ctx = new AudioContext({ sampleRate: LIVE_RATE });
  // On an iPhone, heard with the ring switch on silent too, as a video would be.
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'playback';
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const fx = ctx.createGain();
  const amb = ctx.createGain();
  fx.connect(out);
  amb.connect(out);
  const music = ctx.createGain();
  const dip = ctx.createGain();
  music.connect(dip).connect(out);
  // Listened to for the painting (soundLevels), before their sliders.
  const musicTap = ctx.createAnalyser();
  musicTap.fftSize = 1024;
  musicTap.smoothingTimeConstant = 0;
  const ambTap = ctx.createAnalyser();
  ambTap.fftSize = 1024;
  const voiceTap = ctx.createAnalyser();
  voiceTap.fftSize = 512;
  voiceTap.connect(out);
  engine = { ctx, out, fx, amb, music, dip, musicTap, ambTap, voiceTap, buffers: new Map() };
  out.gain.value = muted ? 0 : volumes.master;
  fx.gain.value = volumes.effects;
  amb.gain.value = volumes.ambience;
  music.gain.value = volumes.music;
  // Sound starts on a click or key, as browsers require; and any click, key or return to the
  // tab wakes it again if it was paused since (a reload, a new audio device, a sleeping tab).
  const unlock = () => {
    if (ctx.state === 'running') return;
    ctx.resume().then(() => {
      startAmbient();
      dispatchEvent(new CustomEvent('life:sound', { detail: { blocked: false } }));
    }).catch(() => {});
  };
  addEventListener('pointerdown', unlock);
  addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) unlock(); });
  ctx.addEventListener('statechange', () => {
    if (ctx.state !== 'running') return;
    void startAmbient(); // here too: some browsers allow sound without a click
    dispatchEvent(new CustomEvent('life:sound', { detail: { blocked: false } }));
  });
  return engine;
}

function load(name: string): Promise<AudioBuffer | null> {
  const en = e();
  if (!en) return Promise.resolve(null);
  if (!en.buffers.has(name)) {
    en.buffers.set(
      name,
      fetch(`/assets/sfx/${encodeURIComponent(name)}.wav`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((b) => (b ? en.ctx.decodeAudioData(b) : null))
        .catch(() => null),
    );
  }
  return en.buffers.get(name)!;
}

export const initAudio = () => void e();

// The sounds, fetched ahead so each is ready when it's wanted: two at a time, and only once
// your conversation is on screen (Game.tsx). They're 60 MB, and all at once they held up
// everything else the page was loading. One that's wanted sooner is fetched there and then.
let warmed = false;
export async function warmSounds() {
  if (warmed) return;
  warmed = true;
  const names = [...new Set([...Object.values(SETS).flat(), ...BEDS.map((b) => b.name), ...DISTANT.map((d) => d.name)])];
  const some = async () => { for (let n = names.shift(); n; n = names.shift()) await load(n); };
  await Promise.all([some(), some()]);
}

// Your music (lib/music.ts) plays through its own bus, once the browser allows sound.
export const musicBus = (el: HTMLAudioElement) => {
  const en = e();
  if (!en) return;
  const src = en.ctx.createMediaElementSource(el);
  src.connect(en.music);
  src.connect(en.musicTap);
};
export const soundReady = () => e()?.ctx.state === 'running';

// The music dips under a spoken line, and comes back slowly, so it doesn't pump between lines.
const dipMusic = (down: boolean) => engine?.dip.gain.setTargetAtTime(down ? 0.35 : 1, engine.ctx.currentTime, down ? 0.15 : 1.2);

// Play one sound from a set, picked at random, slightly varied so repeats don't sound identical.
export async function play(set: SetName, { volume = 1, delay = 0 } = {}) {
  const en = e();
  const names = SETS[set];
  if (!en || !names || !(await awake(en))) return;
  const buf = await load(names[Math.floor(Math.random() * names.length)]);
  if (!buf) return;
  const src = en.ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.96 + Math.random() * 0.08;
  const g = en.ctx.createGain();
  g.gain.value = (VOLUME[set] ?? 0.5) * volume;
  src.connect(g).connect(en.fx);
  src.start(en.ctx.currentTime + delay);
}

async function startAmbient() {
  const en = e();
  if (!en || ambienceOn) return;
  ambienceOn = true;
  for (const [i, bed] of BEDS.entries()) {
    const buf = await load(bed.name);
    if (!buf) continue;
    const src = en.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = en.ctx.createGain();
    g.gain.setValueAtTime(0, en.ctx.currentTime);
    g.gain.linearRampToValueAtTime(bed.volume, en.ctx.currentTime + 6 + i * 3);
    // A slow swell: the bed breathes over about a minute, each at its own pace.
    const lfo = en.ctx.createOscillator();
    lfo.frequency.value = 1 / (40 + i * 23);
    const depth = en.ctx.createGain();
    depth.gain.value = bed.swell;
    lfo.connect(depth).connect(g.gain);
    lfo.start();
    src.connect(g).connect(en.amb);
    g.connect(en.ambTap);
    src.start(0, Math.random() * buf.duration);
  }
  distant();
}

async function distant() {
  const en = e();
  if (!en) return;
  const a = DISTANT[Math.floor(Math.random() * DISTANT.length)];
  const buf = await load(a.name);
  if (buf) {
    const now = en.ctx.currentTime;
    const len = Math.min(buf.duration, a.slice ?? buf.duration);
    const from = a.slice ? Math.random() * Math.max(0, buf.duration - len) : 0;
    const fade = Math.min(1.5, len / 3);
    const src = en.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.92 + Math.random() * 0.12;
    const far = en.ctx.createBiquadFilter(); // distance: the further off, the more muffled
    far.type = 'lowpass';
    far.frequency.value = 1200 + Math.random() * 4000;
    const pan = en.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    const g = en.ctx.createGain();
    const vol = a.volume * (0.6 + Math.random() * 0.6);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(vol, now + fade);
    g.gain.setValueAtTime(vol, now + len - fade);
    g.gain.linearRampToValueAtTime(0, now + len);
    src.connect(far).connect(pan).connect(g).connect(en.amb);
    g.connect(en.ambTap);
    src.start(now, from, len);
  }
  setTimeout(distant, 7000 + Math.random() * 16000);
}

// From the store's settings.
export function applySettings(v: Volumes, m: boolean) {
  volumes = v;
  muted = m;
  const en = e();
  if (!en) return;
  en.out.gain.setTargetAtTime(m ? 0 : v.master, en.ctx.currentTime, 0.05);
  en.amb.gain.setTargetAtTime(v.ambience, en.ctx.currentTime, 0.05);
  en.fx.gain.setTargetAtTime(v.effects, en.ctx.currentTime, 0.05);
  en.music.gain.setTargetAtTime(v.music, en.ctx.currentTime, 0.05);
}

// Everything playing now, as levels for the painting to move by (soundLevels.ts): asked once
// for each frame it draws, dt seconds since the last.
const follow = createSoundLevels();
const wave = new Float32Array(1024);
const pitches = new Float32Array(512);
function loudness(tap: AnalyserNode): number {
  tap.getFloatTimeDomainData(wave);
  let sum = 0;
  for (let i = 0; i < tap.fftSize; i++) sum += wave[i] * wave[i];
  return Math.sqrt(sum / tap.fftSize);
}
// How much of the music is between two pitches, in steps of 43 Hz.
function band(from: number, to: number): number {
  let sum = 0;
  for (let i = from; i <= to; i++) sum += 10 ** (pitches[i] / 10); // silence is -Infinity: nothing
  return Math.sqrt(sum);
}
export function soundLevels(dt: number): Levels {
  const en = engine;
  const heard = { bass: 0, body: 0, air: 0, room: 0, voice: 0 };
  if (en && en.ctx.state === 'running' && !muted && volumes.master > 0) {
    en.musicTap.getFloatFrequencyData(pitches);
    const under = en.dip.gain.value; // under a voice the music steps back here too
    heard.bass = band(1, 4) * under;
    heard.body = band(6, 46) * under;
    heard.air = band(93, 280) * under;
    heard.room = loudness(en.ambTap);
    if (speaking) heard.voice = loudness(en.voiceTap) * 5;
  }
  return follow(heard, { music: volumes.music, room: volumes.ambience }, dt);
}

// A skill's line spoken aloud. One at a time: a new line cuts off the last.
// Resolves when it has finished (or at once if it can't play).
// Wake the sound if it's paused; true if it's running. If the browser still won't allow it,
// say so (the page shows "click anywhere to turn the sound on") rather than staying silent.
async function awake(en: Engine) {
  if (en.ctx.state !== 'running') await en.ctx.resume().catch(() => {});
  if (en.ctx.state !== 'running') dispatchEvent(new CustomEvent('life:sound', { detail: { blocked: true } }));
  return en.ctx.state === 'running';
}

// The newest call to speak or stop: a voice still loading when you stop it, or ask for
// another, never starts.
let call = 0;
let coming = false;

// Is a line being spoken right now, or about to be?
export const lineSounding = () => !!speaking || coming;

// Stop the line being spoken now, if any.
export function stopLine() {
  call++;
  coming = false;
  try {
    speaking?.stop();
  } catch {}
  speaking = null;
  dipMusic(false);
}

// A line's voice, fetched and decoded ahead, so its sound starts with its text.
// One still being made comes as a LiveLine, ready once there's enough of it to start on.
type LiveLine = { pieces: AudioBuffer[]; done: boolean; more: () => Promise<void> };
const voicesReady = new Map<string, Promise<AudioBuffer | LiveLine | null>>();
const voiceQueue = fewAtOnce(2); // the voices for later lines, two at a time
const HEAD_START = 0.7; // seconds in hand before it starts

// Reads a line's sound as it arrives (16 bit stereo) into pieces to play one after another.
function liveLine(en: Engine, url: string, body: ReadableStream<Uint8Array>, over: () => void): Promise<LiveLine | null> {
  let tell: (() => void)[] = [];
  const told = () => { const t = tell; tell = []; t.forEach((f) => f()); };
  const l: LiveLine = { pieces: [], done: false, more: () => (l.done ? Promise.resolve() : new Promise((ok) => tell.push(ok))) };
  const piece = (pcm: Int16Array) => {
    const b = en.ctx.createBuffer(2, pcm.length / 2, LIVE_RATE);
    for (const ch of [0, 1]) {
      const to = b.getChannelData(ch);
      for (let i = 0; i < to.length; i++) to[i] = pcm[i * 2 + ch] / 32768;
    }
    l.pieces.push(b);
    told();
  };
  const seconds = () => l.pieces.reduce((n, b) => n + b.duration, 0);
  void (async () => {
    const reader = body.getReader();
    const block = LIVE_RATE * 4 * 0.1; // a tenth of a second at a time
    let held = new Uint8Array(0);
    const cut = (n: number) => { piece(new Int16Array(held.slice(0, n).buffer)); held = held.slice(n); };
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const both = new Uint8Array(held.length + value.length);
        both.set(held);
        both.set(value, held.length);
        held = both;
        while (held.length >= block) cut(block);
      }
      if (held.length >= 4) cut(held.length - (held.length % 4));
      // Kept whole, to hear again.
      if (l.pieces.length) {
        const whole = en.ctx.createBuffer(2, l.pieces.reduce((n, b) => n + b.length, 0), LIVE_RATE);
        let at = 0;
        for (const b of l.pieces) {
          for (const ch of [0, 1]) whole.copyToChannel(b.getChannelData(ch), ch, at);
          at += b.length;
        }
        if (voicesReady.has(url)) voicesReady.set(url, Promise.resolve(whole));
      }
    } catch {
      voicesReady.delete(url); // broken off: what came is played, and the next ask gets the file
    }
    l.done = true;
    over();
    told();
  })();
  return (async () => {
    while (!l.done && seconds() < HEAD_START) await l.more();
    return l.pieces.length ? l : null;
  })();
}

// now: it's about to be heard, so it doesn't wait behind the others.
export function loadLine(url: string, now = false): Promise<AudioBuffer | LiveLine | null> {
  const en = e();
  if (!en) return Promise.resolve(null);
  const had = voicesReady.get(url);
  if (had) {
    if (now) voiceQueue.now(url);
    return had;
  }
  const made = voiceQueue.turn(url).then(async (over): Promise<AudioBuffer | LiveLine | null> => {
    let live = false; // still being made: it has its connection until the last of it is here
    try {
      const r = await fetch(!STATIC_SITE && url.startsWith('/api/voice/') ? `${url}?live` : url);
      if (!r.ok) return null;
      live = !!r.headers.get('content-type')?.startsWith('audio/L16');
      if (live) return liveLine(en, url, r.body!, over);
      const whole = await r.arrayBuffer();
      over();
      return await en.ctx.decodeAudioData(whole);
    } catch {
      return null;
    } finally {
      if (!live) over();
    }
  });
  if (now) voiceQueue.now(url);
  voicesReady.set(url, made);
  void made.then((b) => { if (!b) voicesReady.delete(url); }); // failed: the next ask tries again
  if (voicesReady.size > 24) voicesReady.delete(voicesReady.keys().next().value!);
  return made;
}

// Says a line, to its end or until it's stopped. false: it couldn't be played at all.
export async function speakLine(url: string): Promise<boolean> {
  stopLine();
  const mine = call;
  coming = true;
  const en = e();
  if (!en || !(await awake(en))) {
    if (mine !== call) return true;
    coming = false;
    return false;
  }
  const buf = await loadLine(url, true);
  if (mine !== call) return true;
  coming = false;
  if (!buf) return false;
  // Softened: it fades in over a quarter second, and a gentle shelf takes the hard top off.
  const fade = en.ctx.createGain();
  fade.gain.setValueAtTime(0.0001, en.ctx.currentTime);
  fade.gain.exponentialRampToValueAtTime(1, en.ctx.currentTime + 0.25);
  const shelf = en.ctx.createBiquadFilter();
  shelf.type = 'highshelf';
  shelf.frequency.value = 4200;
  shelf.gain.value = -5;
  shelf.connect(fade).connect(en.voiceTap);
  // Piece after piece, each starting exactly where the last ends. A whole line is one piece.
  const line: LiveLine = 'pieces' in buf ? buf : { pieces: [buf], done: true, more: () => Promise.resolve() };
  const playing = new Set<AudioBufferSourceNode>();
  let stopped = false;
  let stopNow = () => {};
  const stop = new Promise<void>((ok) => (stopNow = ok));
  const me = { stop: () => { stopped = true; for (const p of playing) p.stop(); stopNow(); } };
  speaking = me;
  dipMusic(true);
  let at = en.ctx.currentTime;
  let last: Promise<void> = Promise.resolve();
  for (let i = 0; !stopped; ) {
    if (i >= line.pieces.length) {
      if (line.done) break;
      await Promise.race([line.more(), stop]);
      continue;
    }
    // It ran dry waiting for more: a breath, then on.
    if (at < en.ctx.currentTime) at = en.ctx.currentTime + (i ? 0.2 : 0);
    const src = en.ctx.createBufferSource();
    src.buffer = line.pieces[i++];
    src.connect(shelf);
    last = new Promise((ok) => { src.onended = () => { playing.delete(src); ok(); }; });
    playing.add(src);
    src.start(at);
    at += src.buffer.duration;
  }
  await Promise.race([last, stop]);
  if (speaking === me) {
    speaking = null;
    dipMusic(false);
  }
  return true;
}

export async function playSkill(skill: string) {
  const s = SKILL_SOUNDS[skill];
  const en = e();
  if (!s || !en || !(await awake(en))) return;
  const buf = await load(s.names[Math.floor(Math.random() * s.names.length)]);
  if (!buf) return;
  const src = en.ctx.createBufferSource();
  src.buffer = buf;
  const g = en.ctx.createGain();
  g.gain.value = s.volume;
  src.connect(g).connect(en.fx);
  src.start(en.ctx.currentTime + 0.08);
}

export async function playThought(id: string, { volume = 0.6 } = {}) {
  const name = THOUGHT_SOUNDS[id];
  const en = e();
  if (!name || !en) return play('lamp');
  if (!(await awake(en))) return;
  const buf = await load(name);
  if (!buf) return play('lamp');
  const src = en.ctx.createBufferSource();
  src.buffer = buf;
  const g = en.ctx.createGain();
  g.gain.value = volume;
  src.connect(g).connect(en.fx);
  src.start();
}

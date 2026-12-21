// Sound, from your own sfx/Sound Effects folder (served at /assets/sfx/). Browsers only
// allow sound after a click or key press, so everything waits for that.
// Three buses into the master: ambience, interaction effects, and spoken lines.
// Volumes and mute live in the store (settingsSlice); AudioSync applies them here.

type SetName =
  | 'type' | 'line' | 'voice' | 'hover' | 'pick' | 'roll' | 'success' | 'failure' | 'restart'
  | 'tick' | 'lamp' | 'passivePass' | 'passiveFail' | 'continue' | 'checkAhead' | 'remember' | 'rememberInk';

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
};
const VOLUME: Record<SetName, number> = {
  type: 0.25, line: 0.45, voice: 0.5, hover: 0.35, pick: 0.6, roll: 0.7, success: 0.7, failure: 0.7,
  restart: 0.6, tick: 0.4, lamp: 0.75, passivePass: 0.45, passiveFail: 0.5, continue: 0.4, checkAhead: 0.35, remember: 0.9, rememberInk: 0.8,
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

export type Volumes = { master: number; ambience: number; effects: number };

type Engine = {
  ctx: AudioContext;
  out: GainNode;
  fx: GainNode;
  amb: GainNode;
  voiceTap: AnalyserNode;
  voiceBuf: Float32Array<ArrayBuffer>;
  buffers: Map<string, Promise<AudioBuffer | null>>;
};

let engine: Engine | null = null;
let volumes: Volumes = { master: 0.5, ambience: 0.35, effects: 0.6 };
let muted = false;
let speaking: AudioBufferSourceNode | null = null;
let ambienceOn = false;

// The engine, made on first use in the browser.
function e(): Engine | null {
  if (typeof window === 'undefined') return null;
  if (engine) return engine;
  const ctx = new AudioContext();
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const fx = ctx.createGain();
  const amb = ctx.createGain();
  fx.connect(out);
  amb.connect(out);
  const voiceTap = ctx.createAnalyser();
  voiceTap.fftSize = 512;
  voiceTap.connect(out);
  engine = { ctx, out, fx, amb, voiceTap, voiceBuf: new Float32Array(voiceTap.fftSize), buffers: new Map() };
  out.gain.value = muted ? 0 : volumes.master;
  fx.gain.value = volumes.effects;
  amb.gain.value = volumes.ambience;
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
    if (ctx.state === 'running') dispatchEvent(new CustomEvent('life:sound', { detail: { blocked: false } }));
  });
  [...Object.values(SETS).flat(), ...BEDS.map((b) => b.name), ...DISTANT.map((d) => d.name)].forEach(load);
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
}

// The speaking voice's loudness now, about 0 (silent) to 1: the painting follows it.
export function voiceLevel(): number {
  const en = engine;
  if (!en || !speaking) return 0;
  en.voiceTap.getFloatTimeDomainData(en.voiceBuf);
  let sum = 0;
  for (const x of en.voiceBuf) sum += x * x;
  return Math.min(1, Math.sqrt(sum / en.voiceBuf.length) * 5);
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

// Is a line being spoken right now?
export const lineSounding = () => !!speaking;

// Stop the line being spoken now, if any.
export function stopLine() {
  try {
    speaking?.stop();
  } catch {}
  speaking = null;
}

export async function speakLine(url: string) {
  const en = e();
  if (!en || !(await awake(en))) return;
  const buf = await fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => (b ? en.ctx.decodeAudioData(b) : null))
    .catch(() => null);
  if (!buf) return;
  try {
    speaking?.stop();
  } catch {}
  const src = en.ctx.createBufferSource();
  src.buffer = buf;
  // Softened: it fades in over a quarter second, and a gentle shelf takes the hard top off.
  const fade = en.ctx.createGain();
  fade.gain.setValueAtTime(0.0001, en.ctx.currentTime);
  fade.gain.exponentialRampToValueAtTime(1, en.ctx.currentTime + 0.25);
  const shelf = en.ctx.createBiquadFilter();
  shelf.type = 'highshelf';
  shelf.frequency.value = 4200;
  shelf.gain.value = -5;
  src.connect(shelf).connect(fade).connect(en.voiceTap);
  src.start();
  speaking = src;
  await new Promise<void>((done) => {
    src.onended = () => {
      if (speaking === src) speaking = null;
      done();
    };
  });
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

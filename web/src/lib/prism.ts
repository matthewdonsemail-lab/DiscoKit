// The background: three skill portraits layered in the dark, each drifting its own way
// and keyed out by its own brightness, so they breathe through one another, all seen
// through a slowly churning prism glass that bends, splits and smudges them.
// It reacts to the game: setMood() says what's happening and sets how hard it all moves;
// pulse() kicks a bloom and a ripple through the glass when something lands; and what you
// hear moves it: each portrait swells as the music builds and settles as it falls, the light with
// it; the room stirs the haze, and a speaking voice glows (soundLevels.ts). It hardly wanders.
// mountPrism(canvas) starts it on a canvas (the Prism component); the rest can be
// called any time, before or after.
import * as THREE from 'three';
import { soundLevels } from './audio';
import { drawWhileSeen } from './drawLoop';
import { createPictures } from './pictures';
import { createPasses } from './prismPasses';
import { optimized } from './img';
import { loadLikeness, type Likeness } from './prismMedia';
import type { Media } from './mediaPaths';

export type Mood = 'idle' | 'thinking' | 'writing' | 'speaking' | 'check';
const MOODS: Record<Mood, number> = { idle: 0, thinking: 0.35, writing: 0.6, speaking: 0.45, check: 1 };
const COLORS: Record<string, string> = { psy: '#705cbb', fys: '#c6496B', int: '#6cc6ce', mot: '#E4b934', thought: '#7fd0b8' };
const ATTR: Record<string, string> = { Intellect: 'int', Psyche: 'psy', Physique: 'fys', Motorics: 'mot' };
const LAYERS = 3;
const PORTRAITS = 6; // held in GPU memory at most: the three on screen and three more
// A skill's portrait, or a thought's picture (thought:<id>) from the Thought Cabinet.
// Optimized (WebP/AVIF, 1080 wide): plenty for a painting that's blurred and graded anyway.
const portraitOf = (id: string) => optimized(id.startsWith('thought:') ? `/assets/data/thought-images/${id.slice(8)}.png` : `/assets/skills/${id}.png`, 1080);

let moodEnergy = 0;
let pending: { portrait: string; cls: string } | null = null; // a speaker named before mounting
// Every mounted painting (the game's, and the Thought Cabinet's when it's open) answers the same calls.
type Api = { media: (m: Media) => void; place: (p: string, cls: string, focus: boolean) => void; pulse: (s: number, c?: string) => void; wake: () => void };
const apis = new Set<Api>();
let quietUntil = 0;

// The game's painting stops drawing while something covers the whole screen (a panel, the
// sign-in): nobody sees it.
let covered = false;
export function setGameCovered(on: boolean) {
  covered = on;
  apis.forEach((a) => a.wake());
}

// A picture, video or sound a tool came across: into the painting it goes, as one of its layers,
// burnt and swelling with the rest. Never the thing itself, only its likeness (server/media.ts).
// It has its layer to itself for a while, and then the portraits take it back.
const STAYS = 45_000;
let mediaUntil = 0;
let mediaOff: ReturnType<typeof setTimeout> | undefined;
export const mediaUp = () => performance.now() < mediaUntil;
export function showMedia(m: Media) {
  apis.forEach((a) => a.media(m));
}
// It's up: a phone's paper goes thinner for it (game.css, .media-up).
function surfaced() {
  mediaUntil = performance.now() + STAYS;
  quietUntil = Math.max(quietUntil, performance.now() + 20_000);
  document.documentElement.classList.add('media-up');
  clearTimeout(mediaOff);
  mediaOff = setTimeout(() => document.documentElement.classList.remove('media-up'), STAYS);
  apis.forEach((a) => a.wake());
}

export function setMood(mood: Mood) {
  moodEnergy = MOODS[mood] ?? 0;
}
// Something landed: a ripple through the glass and a wash of light in its colour.
export function pulse(strength = 1, color?: string) {
  apis.forEach((a) => a.pulse(strength, color));
}
// Whoever is speaking colours the game's thermogram: a skill its attribute's hue, a thought
// the Cabinet's green. Called for every voice, thoughts included.
let hue = new THREE.Color(COLORS.psy);
export function setHue(cls: string) {
  if (COLORS[cls]) hue = new THREE.Color(COLORS[cls]);
}
// The game's painting goes thermal only while voices are at it: through a turn, or while a
// line you clicked is played again. Then it settles back to the plain painting.
let thermal = false;
export function setThermal(on: boolean) {
  thermal = on;
}
// The Thought Cabinet is drawn over the game's own painting, all thermogram while it's open:
// one painting running, not a second one started up each time.
let cabinetOpen = false;
export function setCabinetOpen(on: boolean) {
  cabinetOpen = on;
}
// A skill that speaks comes forward in the painting.
// The turn's chosen speakers (skills, and a thought as thought:<id>): into the painting the
// moment they're picked, all of them at once, and the drift holds off while they speak.
export function showChosen(list: { id: string; cls: string }[]) {
  quietUntil = performance.now() + 180000;
  for (const x of list.slice(-LAYERS)) apis.forEach((a) => a.place(portraitOf(x.id), x.cls, true));
}
export function setSkill(id: string, cls: string) {
  setHue(cls);
  quietUntil = performance.now() + 20000;
  if (apis.size) apis.forEach((a) => a.place(portraitOf(id), cls, true));
  else pending = { portrait: portraitOf(id), cls };
}

// A .cube 3D LUT (red fastest), as a 3D texture: the grades listeningkit-templates writes.
async function loadCube(url: string): Promise<THREE.Data3DTexture | null> {
  const text = await fetch(url).then((r) => (r.ok ? r.text() : '')).catch(() => '');
  const size = Number(/LUT_3D_SIZE\s+(\d+)/.exec(text)?.[1]);
  if (!size) return null;
  const rows = text.split(/\r?\n/).filter((l) => /^\s*-?[\d.]+\s+-?[\d.]+\s+-?[\d.]+\s*$/.test(l));
  const data = new Uint8Array(size * size * size * 4);
  rows.forEach((l, i) => {
    const [r, g, b] = l.trim().split(/\s+/).map(Number);
    data.set([r * 255, g * 255, b * 255, 255], i * 4);
  });
  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RGBAFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// lut: a .cube to grade the painting through (the Thought Cabinet's thermogram); none for the game.
export function mountPrism(canvas: HTMLCanvasElement, onReady: () => void, opts: { lut?: string; game?: boolean } = {}): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false });
  renderer.setPixelRatio(1);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const uniforms: Record<string, THREE.IUniform> = {
    uTex0: { value: blank }, uTex1: { value: blank }, uTex2: { value: blank },
    uColor: { value: [new THREE.Color('#705cbb'), new THREE.Color('#6cc6ce'), new THREE.Color('#E4b934')] },
    uAspect: { value: [1, 1, 1] },
    uBorn: { value: [-99, -99, -99] },
    uFocus: { value: [0, 0, 0] },
    uMedia: { value: [0, 0, 0] },
    uClear: { value: 0 },
    uLeave: { value: [-1, -1, -1] }, // when a slot's picture began fading out (-1: it isn't)
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uEnergy: { value: 0 }, // 0 idle .. 1 a check landing: how hard everything moves
    uPulse: { value: 0 }, // a kick that decays: bloom and a ripple out from the centre
    uVoice: { value: 0 }, // the speaking voice's loudness, now
    uSound: { value: new THREE.Vector4() }, // the music's beat, body and air, and the room
    uSwell: { value: 0 }, // the slow rise and fall of what's playing
    uPulseColor: { value: new THREE.Color('#d8d0c0') },
  };
  const passes = createPasses(renderer, uniforms);

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const res = uniforms.uRes.value as THREE.Vector2;
    if (res.x === w && res.y === h) return;
    renderer.setSize(w, h, false);
    res.set(w, h);
    // The text's column is on the right (game.css, .column); on a narrow window it's all there is.
    uniforms.uClear.value = w > 1000 ? -(620 + 0.04 * w) / 2 / h : 0;
  };

  const loader = new THREE.TextureLoader();
  // A layer: the picture asked into it, and, once it has loaded, that picture waiting its turn.
  type Next = { tex: THREE.Texture; cls: string; focus: boolean; media?: boolean };
  const likenesses = new Map<string, Likeness>(); // what turned up, by its place on the server
  const kinds = new Map<string, Media['kind']>();
  const slots: (string | null)[] = [null, null, null];
  const nexts: (Next | null)[] = [null, null, null];
  const onScreen: (string | null)[] = [null, null, null];
  let oldest = 0;
  let mediaSlot = -1; // the layer something that turned up has, and keeps while it's up
  const pictures = createPictures<THREE.Texture>({
    max: PORTRAITS,
    load: (src) => kinds.has(src) ? loadLikeness(src, kinds.get(src)!).then((l) => { if (l) likenesses.set(src, l); return l?.tex ?? null; }) : new Promise((ok) => loader.load(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, () => ok(null))),
    free: (t) => {
      for (const [src, l] of likenesses) if (l.tex === t) { l.stop(); likenesses.delete(src); }
      t.dispose();
    },
    inUse: (src) => slots.includes(src) || onScreen.includes(src),
  });
  // The waiting picture takes its layer.
  const show = (i: number) => {
    const { tex, cls, focus, media } = nexts[i]!;
    nexts[i] = null;
    onScreen[i] = slots[i];
    uniforms.uLeave.value[i] = -1;
    uniforms[`uTex${i}`].value = tex;
    const img = tex.image as { width: number; height: number };
    uniforms.uAspect.value[i] = img.width / img.height;
    (uniforms.uColor.value[i] as THREE.Color).set(COLORS[cls] ?? '#d8d0c0');
    uniforms.uBorn.value[i] = uniforms.uTime.value;
    uniforms.uMedia.value[i] = media ? 1 : 0;
    if (media) {
      mediaSlot = i;
      surfaced();
      api.pulse(0.9, '#d8733c');
    } else if (mediaSlot === i) mediaSlot = -1;
    uniforms.uFocus.value[i] = focus ? 1 : uniforms.uFocus.value[i];
    pictures.pump(); // the one it replaced can go
  };
  // Put a skill into a layer: the oldest one sinks out and this one rises in its place.
  const place = (portrait: string, cls: string, focus: boolean, media = false) => new Promise<void>((done) => {
    const already = () => {
      const i = slots.indexOf(portrait);
      if (i < 0) return false;
      if (focus) {
        if (nexts[i]) nexts[i]!.focus = true;
        else uniforms.uFocus.value[i] = 1;
      }
      return true;
    };
    if (already()) return done();
    pictures.want(portrait, (tex) => {
      done();
      if (!tex || already()) return;
      // What turned up takes over from the last that did; a portrait never takes its layer meanwhile.
      if (oldest === mediaSlot && mediaUp()) oldest = (oldest + 1) % LAYERS;
      const i = media && mediaSlot >= 0 ? mediaSlot : oldest;
      if (i === oldest) oldest = (oldest + 1) % LAYERS;
      slots[i] = portrait;
      nexts[i] = { tex, cls, focus, media };
      // The picture already in this slot fades out first (2 s, drawn by the loop), then the new one fades in.
      if (!onScreen[i]) show(i);
      else if (uniforms.uLeave.value[i] < 0) uniforms.uLeave.value[i] = uniforms.uTime.value;
    });
  });
  const api: Api = {
    place: (p, cls, focus) => void place(p, cls, focus),
    media: (m) => {
      const src = `/api/media/${m.id}`;
      const up = slots.indexOf(src);
      if (up >= 0 && up === mediaSlot) { // it's there already: it swells again
        uniforms.uBorn.value[up] = uniforms.uTime.value - 2.2;
        uniforms.uFocus.value[up] = 1;
        api.pulse(0.9, '#d8733c');
        return surfaced();
      }
      kinds.set(src, m.kind);
      void place(src, 'thought', true, true);
    },
    wake: () => loop.wake(),
    pulse: (strength, color) => {
      uniforms.uPulse.value = Math.min(1, Math.max(uniforms.uPulse.value, strength));
      if (color) (uniforms.uPulseColor.value as THREE.Color).set(COLORS[color] ?? color);
    },
  };
  apis.add(api);

  // The rest of the time the layers cycle through every skill on their own.
  let list: { id: string; attribute: string }[] = [];
  let next = 0;
  const drift = () => {
    if (!list.length) return Promise.resolve();
    const s = list[next++ % list.length];
    return place(portraitOf(s.id), ATTR[s.attribute] ?? '', false);
  };
  let driftTimer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  (async () => {
    const skills = await fetch('/assets/skills/index.json').then((r) => r.json()).catch(() => []);
    list = (Array.isArray(skills) ? skills : []).filter((s: { id?: string }) => s.id).sort(() => Math.random() - 0.5);
    // Start on whoever the page named as speaking, if anyone, then fill the other layers.
    if (pending) await place(pending.portrait, pending.cls, true);
    pending = null;
    await Promise.all(Array.from({ length: LAYERS - slots.filter(Boolean).length }, drift));
    if (stopped) return;
    onReady();
    driftTimer = setInterval(() => {
      if (loop.allowed() && performance.now() > quietUntil) drift();
    }, 7000);
  })();

  // With a LUT: the painting goes through the grade on its way to the screen.
  let graded = false;
  const warm = { value: 0 };
  const shownHue = hue.clone(); // eases towards whoever is speaking
  const shownThermal = { value: opts.game ? 0 : 1 }; // the Cabinet is always thermal
  const inGame = { value: opts.game ? 1 : 0 }; // 0: graded as the Cabinet's
  let warmFrom = 0;
  if (opts.lut) {
    loadCube(opts.lut).then((lut) => {
      if (!lut) return;
      if (stopped) return lut.dispose();
      warmFrom = performance.now();
      graded = true;
      passes.gradeWith(lut, { uWarm: warm, uGame: inGame, uHue: { value: shownHue }, uThermal: shownThermal });
    });
  }

  let energy = 0;
  const loop = drawWhileSeen((dt) => {
    // Ease towards the mood's energy; the sound's levels come already eased.
    energy += (moodEnergy - energy) * Math.min(1, dt * 1.8);
    uniforms.uEnergy.value = energy;
    const heard = soundLevels(dt);
    uniforms.uVoice.value = heard.voice;
    uniforms.uSwell.value = heard.swell;
    (uniforms.uSound.value as THREE.Vector4).set(heard.beat, heard.body, heard.air, heard.room);
    uniforms.uPulse.value = Math.max(0, uniforms.uPulse.value - dt / 1.6);
    // Time runs a little faster when there's more going on.
    uniforms.uTime.value += dt * (1 + energy * 0.4);
    for (let i = 0; i < LAYERS; i++) uniforms.uFocus.value[i] = Math.max(0, uniforms.uFocus.value[i] - dt * 0.05);
    for (let i = 0; i < LAYERS; i++) if (nexts[i] && uniforms.uTime.value >= uniforms.uLeave.value[i] + 2) show(i);
    resize();
    for (const [src, l] of likenesses) if (onScreen.includes(src)) l.draw();
    if (graded) {
      shownHue.lerp(hue, Math.min(1, dt * 2.2));
      // In the game, into the thermogram quickly when voices start, and out slowly after.
      if (opts.game) {
        const hot = thermal || cabinetOpen;
        shownThermal.value += ((hot ? 1 : 0) - shownThermal.value) * Math.min(1, dt * (cabinetOpen ? 8 : hot ? 3 : 1.1));
        inGame.value += ((cabinetOpen ? 0 : 1) - inGame.value) * Math.min(1, dt * 8);
      }
      const k = Math.min(1, (performance.now() - warmFrom) / 1600);
      warm.value = 1 - (1 - k) ** 3;
    }
    passes.render(graded && shownThermal.value > 0.002); // below that, the grade changes nothing you'd see
  }, () => !(opts.game && covered));

  return () => {
    stopped = true;
    clearInterval(driftTimer);
    loop.stop();
    pictures.close();
    blank.dispose();
    passes.dispose();
    renderer.dispose();
    apis.delete(api);
  };
}

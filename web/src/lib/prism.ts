// The background: three skill portraits layered in the dark, each drifting its own way
// and keyed out by its own brightness, so they breathe through one another, all seen
// through a slowly churning prism glass that bends, splits and smudges them.
// It reacts to the game: setMood() says what's happening and sets how hard it all moves;
// pulse() kicks a bloom and a ripple through the glass when something lands; a speaking
// voice's loudness swells the light and bends the glass as it talks.
// mountPrism(canvas) starts it on a canvas (the Prism component); the rest can be
// called any time, before or after.
import * as THREE from 'three';
import { voiceLevel } from './audio';
import { PRISM_FRAG } from './prismShader';
import { optimized } from './img';

export type Mood = 'idle' | 'thinking' | 'writing' | 'speaking' | 'check';
const MOODS: Record<Mood, number> = { idle: 0, thinking: 0.35, writing: 0.6, speaking: 0.45, check: 1 };
const COLORS: Record<string, string> = { psy: '#705cbb', fys: '#c6496B', int: '#6cc6ce', mot: '#E4b934', thought: '#7fd0b8' };
const ATTR: Record<string, string> = { Intellect: 'int', Psyche: 'psy', Physique: 'fys', Motorics: 'mot' };
const LAYERS = 3;
// A skill's portrait, or a thought's picture (thought:<id>) from the Thought Cabinet.
// Optimized (WebP/AVIF, 1080 wide): plenty for a painting that's blurred and graded anyway.
const portraitOf = (id: string) => optimized(id.startsWith('thought:') ? `/assets/data/thought-images/${id.slice(8)}.png` : `/assets/skills/${id}.png`, 1080);

let moodEnergy = 0;
let pending: { portrait: string; cls: string } | null = null; // a speaker named before mounting
// Every mounted painting (the game's, and the Thought Cabinet's when it's open) answers the same calls.
type Api = { place: (p: string, cls: string, focus: boolean) => void; pulse: (s: number, c?: string) => void };
const apis = new Set<Api>();
let quietUntil = 0;

// The game's painting stops drawing while something covers the whole screen (a panel, the
// sign-in): nobody sees it, and it's a full-screen shader every frame.
let covered = false;
export function setGameCovered(on: boolean) {
  covered = on;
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

// The grade pass: the painting through the LUT, then a thermogram's vignette. The heat sits
// in one patch around the cabinet and bleeds out into the cold through drifting noise, as a
// thermal camera reads them cold; it never fades the whole frame, and nothing goes black.
const GRADE_FRAG = `
  precision highp float;
  precision highp sampler3D;
  varying vec2 vUv;
  uniform sampler2D tPicture;
  uniform sampler3D tLut;
  uniform float uSize;
  uniform float uTime;
  uniform vec2 uRes;
  uniform float uWarm; // 0 → 1 as the cabinet opens: the heat comes up out of the cold
  uniform float uGame;  // 1 on the game screen: the heat in the speaker's hue, swelling with the voice
  uniform vec3 uHue;    // the speaker's colour
  uniform float uVoice; // how loud the voice is right now, 0..1
  uniform float uPulse; // something just landed
  uniform float uThermal; // how far into the thermogram: the Cabinet always, the game while voices speak
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
  void main() {
    vec3 c = clamp(texture2D(tPicture, vUv).rgb, 0.0, 1.0);
    vec3 at = c * ((uSize - 1.0) / uSize) + 0.5 / uSize; // sample cell centres
    vec3 heat = texture(tLut, at).rgb;
    // In the game the heat keeps the photo's own colours, richer, leaning only a little
    // towards the speaker's hue, and burning towards white where it's hottest.
    float lc = dot(c, vec3(0.2126, 0.7152, 0.0722));
    vec3 own = clamp(mix(vec3(lc), c, 1.8) * 1.5, 0.0, 1.0);
    vec3 warmed = mix(own, own * (0.55 + uHue * 0.9), 0.3);
    warmed = mix(warmed, vec3(1.0, 0.96, 0.9), smoothstep(0.75, 1.0, lc) * 0.5);
    heat = mix(heat, warmed, uGame);
    // Distance from the hot patch (left of centre, behind the lattice), in screen proportions.
    vec2 p = vUv - vec2(0.36 - uGame * 0.06 + 0.03 * sin(uTime * 0.11), 0.47 + 0.03 * cos(uTime * 0.09));
    p.x *= uRes.x / max(uRes.y, 1.0);
    float t = uTime * 0.04;
    float edge = fbm(vUv * 3.2 + vec2(t, -t * 0.7)) * 0.55 + fbm(vUv * 9.0 - t) * 0.18;
    float d = length(p) + edge - 0.36;
    // In the game the patch is small and cool while it's quiet, and blooms as the voice talks.
    float swell = uGame * 0.0; // steady: the patch doesn't pump with the voice's peaks
    float mask = 1.0 - smoothstep(0.05, 0.42 + uGame * 0.35, d + (1.0 - uWarm) * 0.6 + swell); // in the game, a wider, softer patch
    // Blotches inside the patch go cold too, at random.
    mask *= smoothstep(0.18, 0.42, fbm(vUv * 5.0 + vec2(-t * 1.3, t)));
    // Outside the patch it's still a thermogram, only cold: the same picture on the bottom of
    // thermograph_orange's ramp, (30,8,4) to (120,30,10) and a touch of (215,80,20).
    float l = dot(heat, vec3(0.2126, 0.7152, 0.0722));
    vec3 cold = mix(vec3(0.118, 0.031, 0.016), vec3(0.47, 0.118, 0.039), smoothstep(0.15, 0.85, l));
    cold = mix(cold, vec3(0.84, 0.31, 0.08), smoothstep(0.8, 1.0, l) * 0.35);
    // The game's cold: the photo's colours too, deep and dark enough for the text over it,
    // with a shade of the speaker's hue in the shadows.
    vec3 coldOwn = mix(vec3(lc), c, 1.4) * 0.68 + uHue * 0.05; // still the picture, only a little cooler
    cold = mix(cold, coldOwn, uGame);
    vec3 col = mix(cold, heat, mask);
    col += (hash(vUv * uRes + uTime) - 0.5) * 0.035; // sensor grain
    gl_FragColor = vec4(mix(c, col, uThermal), 1.0);
  }
`;

// lut: a .cube to grade the painting through (the Thought Cabinet's thermogram); none for the game.
export function mountPrism(canvas: HTMLCanvasElement, onReady: () => void, opts: { lut?: string; game?: boolean } = {}): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const uniforms: Record<string, THREE.IUniform> = {
    uTex0: { value: blank }, uTex1: { value: blank }, uTex2: { value: blank },
    uColor: { value: [new THREE.Color('#705cbb'), new THREE.Color('#6cc6ce'), new THREE.Color('#E4b934')] },
    uAspect: { value: [1, 1, 1] },
    uBorn: { value: [-99, -99, -99] },
    uFocus: { value: [0, 0, 0] },
    uLeave: { value: [-1, -1, -1] }, // when a slot's picture began fading out (-1: it isn't)
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uEnergy: { value: 0 }, // 0 idle .. 1 a check landing: how hard everything moves
    uPulse: { value: 0 }, // a kick that decays: bloom and a ripple out from the centre
    uVoice: { value: 0 }, // the speaking voice's loudness, now
    uPulseColor: { value: new THREE.Color('#d8d0c0') },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: PRISM_FRAG,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const res = uniforms.uRes.value as THREE.Vector2;
    if (res.x === w && res.y === h) return;
    renderer.setSize(w, h, false);
    res.set(w, h);
  };

  const loader = new THREE.TextureLoader();
  const cache = new Map<string, Promise<THREE.Texture | null>>();
  const texture = (src: string) => {
    if (!cache.has(src)) cache.set(src, new Promise((ok) => loader.load(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, () => ok(null))));
    return cache.get(src)!;
  };
  const slots: (string | null)[] = [null, null, null];
  let oldest = 0;
  // Put a skill into a layer: the oldest one sinks out and this one rises in its place.
  const place = async (portrait: string, cls: string, focus: boolean) => {
    const held = slots.indexOf(portrait);
    if (held >= 0) {
      if (focus) uniforms.uFocus.value[held] = 1;
      return;
    }
    const tex = await texture(portrait);
    if (!tex) return;
    const i = oldest;
    oldest = (oldest + 1) % LAYERS;
    slots[i] = portrait;
    // The picture already in this slot fades out first (2 s), then the new one fades in.
    if (uniforms.uBorn.value[i] > -50) {
      uniforms.uLeave.value[i] = uniforms.uTime.value;
      await new Promise((ok) => setTimeout(ok, 2100));
      if (stopped || slots[i] !== portrait) return; // replaced again meanwhile
    }
    uniforms.uLeave.value[i] = -1;
    uniforms[`uTex${i}`].value = tex;
    const img = tex.image as { width: number; height: number };
    uniforms.uAspect.value[i] = img.width / img.height;
    (uniforms.uColor.value[i] as THREE.Color).set(COLORS[cls] ?? '#d8d0c0');
    uniforms.uBorn.value[i] = uniforms.uTime.value;
    if (focus) uniforms.uFocus.value[i] = 1;
  };
  const api: Api = {
    place: (p, cls, focus) => void place(p, cls, focus),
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
      if (performance.now() > quietUntil) drift();
    }, 7000);
  })();

  // With a LUT: the painting renders to a target, then through the grade to the screen.
  let grade: THREE.Scene | null = null;
  const warm = { value: 0 };
  const shownHue = hue.clone(); // eases towards whoever is speaking
  const shownThermal = { value: opts.game ? 0 : 1 }; // the Cabinet is always thermal
  let warmFrom = 0;
  let target: THREE.WebGLRenderTarget | null = null;
  if (opts.lut) {
    loadCube(opts.lut).then((lut) => {
      if (!lut || stopped) return;
      warmFrom = performance.now();
      target = new THREE.WebGLRenderTarget(1, 1);
      grade = new THREE.Scene();
      grade.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { tPicture: { value: target.texture }, tLut: { value: lut }, uSize: { value: lut.image.width }, uTime: uniforms.uTime, uRes: uniforms.uRes, uWarm: warm, uGame: { value: opts.game ? 1 : 0 }, uHue: { value: shownHue }, uVoice: uniforms.uVoice, uPulse: uniforms.uPulse, uThermal: shownThermal },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: GRADE_FRAG,
      })));
    });
  }

  const timer = new THREE.Timer();
  timer.connect(document); // pauses cleanly while the tab is hidden
  let energy = 0;
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.1); // no jump after a hidden tab comes back
    if (opts.game && covered) return;
    // Ease towards the mood's energy; the voice follows the speaker's loudness closely.
    energy += (moodEnergy - energy) * Math.min(1, dt * 1.8);
    uniforms.uEnergy.value = energy;
    const v = voiceLevel();
    uniforms.uVoice.value += (v - uniforms.uVoice.value) * Math.min(1, dt * (v > uniforms.uVoice.value ? 18 : 6));
    uniforms.uPulse.value = Math.max(0, uniforms.uPulse.value - dt / 1.6);
    // Time itself runs faster when there's more going on: everything drifts quicker.
    uniforms.uTime.value += dt * (1 + energy * 1.2); // steady drift, not sped up by the voice
    for (let i = 0; i < LAYERS; i++) uniforms.uFocus.value[i] = Math.max(0, uniforms.uFocus.value[i] - dt * 0.05);
    resize();
    if (grade && target) {
      shownHue.lerp(hue, Math.min(1, dt * 2.2));
      // In the game, into the thermogram quickly when voices start, and out slowly after.
      if (opts.game) shownThermal.value += ((thermal ? 1 : 0) - shownThermal.value) * Math.min(1, dt * (thermal ? 3 : 1.1));
      const k = Math.min(1, (performance.now() - warmFrom) / 1600);
      warm.value = 1 - (1 - k) ** 3;
      const res = uniforms.uRes.value as THREE.Vector2;
      if (target.width !== res.x || target.height !== res.y) target.setSize(res.x, res.y);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(grade, camera);
    } else renderer.render(scene, camera);
  });

  return () => {
    stopped = true;
    clearInterval(driftTimer);
    renderer.setAnimationLoop(null);
    timer.dispose();
    material.dispose();
    target?.dispose();
    renderer.dispose();
    apis.delete(api);
  };
}

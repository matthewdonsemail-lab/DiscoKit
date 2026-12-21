// The background: three skill portraits layered in the dark, each drifting its
// own way and keyed out by its own brightness, so they breathe through one
// another, all seen through a slowly churning prism glass that bends, splits and
// smudges them. Warm bloom, a heat shimmer, soft spray where they dissolve, smoke.
// It reacts to the game: setMood() says what's happening (idle, thinking, writing,
// speaking, check) and sets how hard it all moves; pulse() kicks a bloom and a
// ripple through the glass when something lands; a speaking voice's loudness
// swells the light and bends the glass as it talks.
import * as THREE from 'three';
import { voiceLevel } from '../audio/index.ts';
import { fragmentShader, vertexShader } from './shaders/prism.ts';
import { ATTR_CLASS, attrColor } from '../constants/attributes.ts';
import { addStyle } from '../utils/dom.ts';
import { sleep } from '../utils/async.ts';
import type { AttributeName, SkillEntry } from '../types/skills.ts';

const canvas = document.createElement('canvas');
canvas.id = 'prism';
document.body.prepend(canvas);

addStyle(`
  #prism { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 0; display: block; opacity: 0; transition: opacity 1.4s ease; }
  #prism.ready { opacity: 1; }
  .outerContainer { z-index: 1; }
  .photoContainer { position: fixed; top: 0; left: 0; width: 100%; z-index: 2; pointer-events: none; }
`);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blank.needsUpdate = true;

const LAYERS = 3;
const uniforms = {
  uTex0: { value: blank as THREE.Texture }, uTex1: { value: blank as THREE.Texture }, uTex2: { value: blank as THREE.Texture },
  uColor: { value: [new THREE.Color('#705cbb'), new THREE.Color('#6cc6ce'), new THREE.Color('#E4b934')] },
  uAspect: { value: [1, 1, 1] },
  uBorn: { value: [-99, -99, -99] },
  uFocus: { value: [0, 0, 0] },
  uTime: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uEnergy: { value: 0 },   // 0 idle .. 1 a check landing: how hard everything moves
  uPulse: { value: 0 },    // a kick that decays: bloom and a ripple out from the centre
  uVoice: { value: 0 },    // the speaking voice's loudness, now
  uPulseColor: { value: new THREE.Color('#d8d0c0') },
};
// Each layer's texture uniform, by layer.
const texUniforms = [uniforms.uTex0, uniforms.uTex1, uniforms.uTex2];

scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader })));

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (uniforms.uRes.value.x === w && uniforms.uRes.value.y === h) return;
  renderer.setSize(w, h, false);
  uniforms.uRes.value.set(w, h);
}

const loader = new THREE.TextureLoader();
const cache = new Map<string, Promise<THREE.Texture<HTMLImageElement> | null>>();
function texture(src: string) {
  let t = cache.get(src);
  if (!t) {
    t = new Promise((ok) => loader.load(src, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; ok(tex); }, undefined, () => ok(null)));
    cache.set(src, t);
  }
  return t;
}

const slots: (string | null)[] = [null, null, null];
let oldest = 0;

// Put a skill into a layer: the oldest one sinks out and this one rises in its place.
async function place(portrait: string, cls: string | undefined, focus: boolean) {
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
  texUniforms[i]!.value = tex;
  uniforms.uAspect.value[i] = tex.image.width / tex.image.height;
  uniforms.uColor.value[i]!.set(attrColor(cls) ?? '#d8d0c0');
  uniforms.uBorn.value[i] = uniforms.uTime.value;
  if (focus) uniforms.uFocus.value[i] = 1;
}

// What the game is doing, and how much that stirs the painting.
const MOODS = { idle: 0, thinking: 0.35, writing: 0.6, speaking: 0.45, check: 1 };
export type Mood = keyof typeof MOODS;
let moodEnergy = 0;
let energy = 0;
export function setMood(mood: Mood) {
  moodEnergy = MOODS[mood] ?? 0;
}
// Something landed: a ripple through the glass and a wash of light in its colour.
// color: an attribute class (psy, int…) or any CSS colour.
export function pulse(strength = 1, color?: string) {
  uniforms.uPulse.value = Math.min(1, Math.max(uniforms.uPulse.value, strength));
  if (color) uniforms.uPulseColor.value.set(attrColor(color) ?? color);
}

// A skill that speaks comes forward in the painting.
let quietUntil = 0;
let firstSkill: (portrait: string) => void = () => {};
const firstSpeaker = new Promise<string>((ok) => { firstSkill = ok; });
export function setSkill({ portrait, cls }: { portrait: string | null | undefined; cls?: string }) {
  if (!portrait) return;
  firstSkill(portrait);
  quietUntil = performance.now() + 20000;
  place(portrait, cls, true);
}

// The rest of the time the layers cycle through every skill on their own.
const skills: unknown = await fetch('skills/index.json').then((r) => r.json()).catch(() => []);
const list = (Array.isArray(skills) ? (skills as Partial<SkillEntry>[]) : []).filter((s) => s.id).sort(() => Math.random() - 0.5);
let next = 0;
const drift = () => {
  if (!list.length) return Promise.resolve();
  const s = list[next++ % list.length]!;
  return place(`skills/${s.id}.png`, ATTR_CLASS[s.attribute as AttributeName] ?? '', false);
};
// The painting fades in once its first layers have loaded, rather than popping in.
// Wait for the page to say who's speaking (or a moment, if no one is), so the
// painting starts on them instead of jumping there after it's visible.
await Promise.race([firstSpeaker, sleep(3000)]);
await sleep(50);
await Promise.all(Array.from({ length: LAYERS - slots.filter(Boolean).length }, drift));
canvas.classList.add('ready');
setInterval(() => { if (performance.now() > quietUntil) drift(); }, 7000);

const timer = new THREE.Timer(); // THREE.Clock is deprecated
timer.connect(document); // pauses cleanly while the tab is hidden
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1); // no jump after a hidden tab comes back
  // Ease towards the mood's energy; the voice follows the speaker's loudness closely.
  energy += (moodEnergy - energy) * Math.min(1, dt * 1.8);
  uniforms.uEnergy.value = energy;
  const v = voiceLevel();
  uniforms.uVoice.value += (v - uniforms.uVoice.value) * Math.min(1, dt * (v > uniforms.uVoice.value ? 18 : 6));
  uniforms.uPulse.value = Math.max(0, uniforms.uPulse.value - dt / 1.6);
  // Time itself runs faster when there's more going on: everything drifts quicker.
  uniforms.uTime.value += dt * (1 + energy * 2.2 + uniforms.uVoice.value * 1.5);
  for (let i = 0; i < LAYERS; i++) uniforms.uFocus.value[i] = Math.max(0, uniforms.uFocus.value[i]! - dt * 0.05);
  resize();
  renderer.render(scene, camera);
});

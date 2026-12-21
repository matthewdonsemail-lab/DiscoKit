// Ambience: three long beds looping under everything, each slowly swelling and
// receding, plus distant one-off sounds at random gaps, each placed somewhere
// left or right, muffled by distance and faded in and out. It starts with the
// first click or key press (browsers only allow sound after one).
import { ambBus, ctx } from './mixer.ts';
import { load } from './effects.ts';
import { AMBIENT_BEDS, AMBIENT_DISTANT } from '../constants/sounds.ts';

[...AMBIENT_BEDS, ...AMBIENT_DISTANT].forEach((a) => load(a.name));

let ambienceOn = false;
async function startAmbient() {
  if (ambienceOn) return;
  ambienceOn = true;
  for (const [i, bed] of AMBIENT_BEDS.entries()) {
    const buf = await load(bed.name);
    if (!buf) continue;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(bed.volume, ctx.currentTime + 6 + i * 3);
    // A slow swell: the bed breathes over about a minute, each at its own pace.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 1 / (40 + i * 23);
    const depth = ctx.createGain();
    depth.gain.value = bed.swell ?? 0;
    lfo.connect(depth).connect(g.gain);
    lfo.start();
    src.connect(g).connect(ambBus);
    src.start(0, Math.random() * buf.duration);
  }
  distant();
}

async function distant() {
  const a = AMBIENT_DISTANT[Math.floor(Math.random() * AMBIENT_DISTANT.length)]!;
  const buf = await load(a.name);
  if (buf) {
    const now = ctx.currentTime;
    const len = Math.min(buf.duration, a.slice ?? buf.duration);
    const from = a.slice ? Math.random() * Math.max(0, buf.duration - len) : 0;
    const fade = Math.min(1.5, len / 3);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.92 + Math.random() * 0.12;
    const far = ctx.createBiquadFilter(); // distance: the further off, the more muffled
    far.type = 'lowpass';
    far.frequency.value = 1200 + Math.random() * 4000;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    const g = ctx.createGain();
    const vol = a.volume * (0.6 + Math.random() * 0.6);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(vol, now + fade);
    g.gain.setValueAtTime(vol, now + len - fade);
    g.gain.linearRampToValueAtTime(0, now + len);
    src.connect(far).connect(pan).connect(g).connect(ambBus);
    src.start(now, from, len);
  }
  setTimeout(distant, 7000 + Math.random() * 16000);
}

const unlock = () => {
  ctx.resume().then(startAmbient);
  removeEventListener('pointerdown', unlock);
  removeEventListener('keydown', unlock);
};
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

// A skill's line spoken aloud (engine/voice on the server). One at a time: a new
// line cuts off the last. Through the master volume, so mute and the slider hold.
import { ctx, decode, out } from './mixer.ts';

let speaking: AudioBufferSourceNode | null = null;
// The voice runs through an analyser, so the painting can follow how loud it is.
const voiceTap = ctx.createAnalyser();
voiceTap.fftSize = 512;
voiceTap.connect(out);
const voiceBuf = new Float32Array(voiceTap.fftSize);

// The speaking voice's loudness now, about 0 (silent) to 1.
export function voiceLevel() {
  if (!speaking) return 0;
  voiceTap.getFloatTimeDomainData(voiceBuf);
  let sum = 0;
  for (const x of voiceBuf) sum += x * x;
  return Math.min(1, Math.sqrt(sum / voiceBuf.length) * 5);
}

// Resolves when the line has finished (or at once if it can't play).
export async function speakLine(url: string) {
  if (ctx.state !== 'running') return;
  const buf = await decode(url);
  if (!buf) return;
  try { speaking?.stop(); } catch {}
  const src = ctx.createBufferSource();
  src.buffer = buf;
  // Softened: it fades in over a quarter second instead of starting at full,
  // and a gentle shelf takes the hard top off the synthesised voice.
  const fade = ctx.createGain();
  fade.gain.setValueAtTime(0.0001, ctx.currentTime);
  fade.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 0.25);
  const shelf = ctx.createBiquadFilter();
  shelf.type = 'highshelf';
  shelf.frequency.value = 4200;
  shelf.gain.value = -5;
  src.connect(shelf).connect(fade).connect(voiceTap);
  src.start();
  speaking = src;
  await new Promise<void>((done) => { src.onended = () => { if (speaking === src) speaking = null; done(); }; });
}

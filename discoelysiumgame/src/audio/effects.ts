// The interaction effects, from your own sfx/Sound Effects folder (served at /sfx/):
// keys, picks, rolls, check results, and a thought's own sound.
import { ctx, decode, fxBus } from './mixer.ts';
import { SOUND_SETS, SOUND_VOLUME, THOUGHT_SOUNDS, type SoundSet } from '../constants/sounds.ts';

const buffers = new Map<string, Promise<AudioBuffer | null>>();
// Load a sound once; every later call gets the same buffer.
export function load(name: string): Promise<AudioBuffer | null> {
  let b = buffers.get(name);
  if (!b) {
    b = decode(`/sfx/${encodeURIComponent(name)}.wav`);
    buffers.set(name, b);
  }
  return b;
}
Object.values(SOUND_SETS).flat().forEach(load);

// Play one sound from a set, picked at random, slightly varied so repeats don't sound identical.
// Browsers only allow sound after a click or key press; until then this does nothing.
export async function play(set: SoundSet, { volume = 1, delay = 0 } = {}) {
  const names: string[] | undefined = SOUND_SETS[set];
  if (!names || ctx.state !== 'running') return;
  const buf = await load(names[Math.floor(Math.random() * names.length)]!);
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.96 + Math.random() * 0.08;
  const g = ctx.createGain();
  g.gain.value = (SOUND_VOLUME[set] ?? 0.5) * volume;
  src.connect(g).connect(fxBus);
  src.start(ctx.currentTime + delay);
}

// A thought's own sound, or the lamp switch when it has none.
export async function playThought(id: string, { volume = 0.6 } = {}) {
  const name = THOUGHT_SOUNDS[id];
  if (!name) return play('lamp');
  if (ctx.state !== 'running') return;
  const buf = await load(name);
  if (!buf) return play('lamp');
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = volume;
  src.connect(g).connect(fxBus);
  src.start();
}

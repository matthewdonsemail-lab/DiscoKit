// The audio graph everything plays into: the master volume, and under it two
// channels, the ambience and the interaction effects. Volumes and mute are
// remembered in localStorage.
export const ctx = new AudioContext();
export const out = ctx.createGain();
out.connect(ctx.destination);
// Two channels into the master: the ambience, and the interaction effects.
export const fxBus = ctx.createGain();
export const ambBus = ctx.createGain();
fxBus.connect(out);
ambBus.connect(out);

export type Channel = 'master' | 'ambience' | 'effects';
export const volumes: Record<Channel, number> =
  (JSON.parse(localStorage.getItem('lifeVolume') ?? 'null') as Record<Channel, number> | null) ?? { master: 0.5, ambience: 0.35, effects: 0.6 };
let muted = localStorage.getItem('lifeMuted') === '1';
out.gain.value = muted ? 0 : volumes.master;
fxBus.gain.value = volumes.effects;
ambBus.gain.value = volumes.ambience;
const BUS: Record<Channel, GainNode> = { master: out, ambience: ambBus, effects: fxBus };

// Called whenever mute changes, so the volume panel can follow.
let onMuteChange = () => {};
export const whenMuteChanges = (fn: () => void) => { onMuteChange = fn; };

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('lifeMuted', m ? '1' : '0');
  out.gain.setTargetAtTime(m ? 0 : volumes.master, ctx.currentTime, 0.05);
  onMuteChange();
}
export const isMuted = () => muted;

export function setVolume(which: Channel, v: number) {
  volumes[which] = v;
  localStorage.setItem('lifeVolume', JSON.stringify(volumes));
  if (which === 'master' && muted) return;
  BUS[which].gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}

// Fetch and decode a sound file; null when it's missing or won't decode.
export const decode = (url: string): Promise<AudioBuffer | null> =>
  fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => (b ? ctx.decodeAudioData(b) : null))
    .catch(() => null);

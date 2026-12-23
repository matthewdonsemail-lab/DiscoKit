// What you hear, as levels the painting moves by (prism.ts), each 0 to 1: the music's beat, its
// body and its air (cymbals, breath), the room around you, the voice speaking, and the swell:
// the slow rise and fall of it all, over a phrase, not a beat.
// Each is measured against the loudest it's been lately, so a quiet song moves it as much as a
// loud one, and scaled by its slider in Settings: turned down, it moves the painting less.
export type Heard = { bass: number; body: number; air: number; room: number; voice: number };
export type Sliders = { music: number; room: number };
export type Levels = { beat: number; body: number; air: number; room: number; voice: number; swell: number };

const FORGET = 12; // seconds for a loud passage to be forgotten
const FLOOR = { bass: 0.004, body: 0.003, air: 0.0008, room: 0.0008 }; // under this it's as good as silence
const ease = (v: number, to: number, dt: number, up: number, down: number) => v + (to - v) * Math.min(1, dt * (to > v ? up : down));
const share = (slider: number) => Math.min(1, slider * 2); // half way up is all of it

export function createSoundLevels() {
  const now: Levels = { beat: 0, body: 0, air: 0, room: 0, voice: 0, swell: 0 };
  const peak = { ...FLOOR };
  let usual = 0; // how much bass there's been: a beat is what stands out of it
  let phrase = 0, low = 0, high = 0; // the music's loudness over a second or so, and how far it's ranged lately
  const against = (k: keyof typeof FLOOR, x: number, dt: number) => {
    peak[k] = Math.max(x, FLOOR[k], peak[k] * Math.exp(-dt / FORGET));
    return x / peak[k];
  };
  return (heard: Heard, sliders: Sliders, dt: number): Levels => {
    const bass = against('bass', heard.bass, dt);
    usual = ease(usual, bass, dt, 1.5, 1.5);
    const beat = Math.min(1, bass * 0.3 + Math.max(0, bass - usual) * 1.4);
    // Up quickly, down slowly: it swells and settles, it never flickers.
    now.beat = ease(now.beat, beat * share(sliders.music), dt, 16, 4);
    now.body = ease(now.body, against('body', heard.body, dt) * share(sliders.music), dt, 6, 2.5);
    now.air = ease(now.air, against('air', heard.air, dt) * share(sliders.music), dt, 9, 3.5);
    now.room = ease(now.room, against('room', heard.room, dt) * share(sliders.room), dt, 2, 1);
    now.voice = ease(now.voice, Math.min(1, heard.voice), dt, 12, 4);
    // Mostly where the music is between its quietest and loudest of late, so a song that's
    // loud all through still rises and falls.
    phrase = ease(phrase, against('body', heard.body, dt), dt, 2.5, 2.5);
    low = Math.min(phrase, ease(low, phrase, dt, 1 / FORGET, 1 / FORGET));
    high = Math.max(phrase, ease(high, phrase, dt, 1 / FORGET, 1 / FORGET));
    const risen = (phrase - low) / Math.max(high - low, 0.2);
    const music = Math.min(1, phrase * 0.3 + risen * 0.7) * share(sliders.music);
    now.swell = ease(now.swell, Math.max(music, now.voice * 0.6), dt, 1.8, 0.9);
    return now;
  };
}

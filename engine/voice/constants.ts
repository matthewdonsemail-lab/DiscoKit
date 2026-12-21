// The voice's fixed numbers: API addresses, the model, the free plan's limits, how each skill
// is delivered, Pocket's built-in voices and the mastering chain's settings.
import type { Delivery, Space, SpaceName } from './types.ts';

export const INWORLD_API = 'https://api.inworld.ai';
export const MODEL = process.env.LIFE_VOICE_MODEL ?? 'inworld-tts-2'; // the model that follows [delivery] directions (flash ignores them)
export const CLIP_HOST = 'https://pub-1f011893bdfa4928bd54db77ca23344e.r2.dev';
export const REF_SECONDS = { least: 8, most: 28 }; // Inworld takes 3 to 30 s
export const MAX_REFS = 5;
export const POOL = 4; // skill voices kept alive, under the free plan's 5
export const CLONES_PER_MINUTE = 2;
export const NO_CREDITS = 'Inworld 402: no credits remaining';
export const NO_CREDITS_PAUSE = 5 * 60_000; // after a 402, nothing is asked of Inworld for this long
export const DEFAULT_POCKET_URL = 'http://localhost:8765';

// How each skill is performed in the game. One actor voices all 24 (median pitch 75-83 Hz,
// loudness within 2 dB), so a clone of any of them has the same timbre: what makes Shivers
// Shivers is the delivery. Measured with numpy from 20 of each skill's own clips
// (data/voice/skill_delivery_measured.json): words per second, pitch range, brightness,
// pauses. rate is the skill's speed against the 4.07 w/s average; how opens every line as an
// Inworld direction, and Savant's own [tags] inside the line move on from it.
const DELIVERY_RAW: Record<string, [wps: number, how: string]> = {
  //                       w/s   range bright pause
  Logic: [3.99, 'say it evenly and precisely, a cool measured analyst'], //              36  2330  .37
  Encyclopedia: [3.52, 'say it like an enthusiastic lecturer, unhurried, savouring the facts'], // 48 2432 .38
  Rhetoric: [3.81, 'say it quick-witted and persuasive, clipped, few pauses'], //      39  2501  .34
  Drama: [3.93, 'say it theatrically, flamboyant, with sweeping rises and falls'], // 66  2725  .39
  Conceptualization: [3.91, 'say it dreamy and artistic, airy, lingering on images'], // 44 2381 .37
  'Visual Calculus': [4.25, 'say it cool and clinical, exact, unhurried'], //           36  2489  .38
  Volition: [4.15, 'say it warm, steady and firm, grounded, taking pauses'], //         38  2052  .44
  'Inland Empire': [4.31, 'murmur it softly in a low, eerie, dreamlike voice'], //      35  2121  .38
  Empathy: [4.22, 'say it gently and quietly, tender, with little pitch variation'], // 27  2438  .39
  Authority: [4.48, 'say it commanding and forceful, clipped, flat and certain'], //    29  2311  .43
  'Esprit de Corps': [4.0, 'say it wistful and cinematic, like narrating a film'], //    47  2790  .39
  Suggestion: [4.64, 'say it smooth and silky, ingratiating, a little conspiratorial'], // 36 2453 .40
  Endurance: [3.99, 'say it booming and gruff, with big swings in pitch'], //          115  2587  .39
  'Pain Threshold': [3.96, 'say it gritty and strained, relishing the hurt'], //        39  2624  .37
  'Physical Instrument': [3.96, 'say it loud and macho, a barking coach, low and chesty'], // 34 1970 .42
  Electrochemistry: [4.3, 'say it sleazy and indulgent, grinning, lazy pauses'], //     36  2481  .44
  Shivers: [3.63, 'say it slowly in a hushed, distant, airy voice, cold as wind, flat and even'], // 30 2648 .39
  'Half Light': [3.64, 'say it tense and menacing, a low urgent snarl'], //             47  2208  .37
  'Hand/Eye Coordination': [4.63, 'say it quick, tight and focused, flat'], //          32  2259  .38
  Perception: [3.86, 'say it alert and crisp, noticing'], //                            32  2371  .39
  'Reaction Speed': [4.21, 'say it quick, low and sharp, dark'], //                     36  1787  .40
  'Savoir Faire': [4.33, 'say it cocky and playful, smooth swagger, teasing pauses'], // 36  2358  .45
  Interfacing: [3.99, 'say it calm, tactile and matter-of-fact, low'], //               33  1970  .40
  Composure: [4.66, 'say it cool and unbothered, smooth and quick'], //                 35  2330  .43
};
export const DELIVERY: Record<string, Delivery> = Object.fromEntries(
  Object.entries(DELIVERY_RAW).map(([k, [wps, how]]) => [k, { how, rate: +Math.min(1.15, Math.max(0.85, wps / 4.07)).toFixed(2) }]),
);

// Pocket TTS's built-in voices, the fallback when a skill can't be cloned.
export const BUILT_IN = ['marius', 'javert', 'jean', 'paul', 'george', 'charles', 'michael', 'peter_yearsley', 'stuart_bell', 'bill_boerst', 'caro_davy', 'alba', 'cosette', 'eponine', 'eve', 'fantine', 'jane', 'mary', 'vera', 'anna', 'azelma'];

// The mastering chain (mastering.ts). Change FX_VERSION when the chain changes, so lines remake.
export const FX_VERSION = 'fx3';
export const SPACES: Record<SpaceName, Space> = {
  room: { seconds: 0.45, decay: 13, top: 5500, predelay: 8, mix: 0.09 }, // the skills: a small, warm room, just felt
  inner: { seconds: 1.1, decay: 6, top: 4200, predelay: 18, mix: 0.16 }, // the thoughts: a little more space, inside your head
};
export const PRE = 'aresample=44100,highpass=f=75,lowpass=f=11500,deesser=i=0.35:f=0.5,equalizer=f=180:t=q:w=1.1:g=2.5,equalizer=f=3000:t=q:w=1.3:g=1.8,equalizer=f=7500:t=q:w=2:g=-1.5,acompressor=threshold=-21dB:ratio=3:attack=8:release=180:makeup=2,pan=stereo|c0=c0|c1=c0';

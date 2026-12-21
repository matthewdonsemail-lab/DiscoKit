// The sound files the game plays, by name inside sfx/Sound Effects (served at /sfx/<name>.wav).

// The interaction effects: each set is played one at a time, a random pick.
export const SOUND_SETS = {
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
} satisfies Record<string, string[]>;

export type SoundSet = keyof typeof SOUND_SETS;

// Each set's volume (0-1) before the effects slider.
export const SOUND_VOLUME: Partial<Record<SoundSet, number>> = { type: 0.25, line: 0.45, voice: 0.5, hover: 0.35, pick: 0.6, roll: 0.7, success: 0.7, failure: 0.7, restart: 0.6, tick: 0.4, lamp: 0.75, passivePass: 0.45, passiveFail: 0.5 };

export interface AmbientSound {
  name: string;
  volume: number;
  swell?: number; // a bed's slow swell, in gain
  slice?: number; // play only this many seconds, from a random point
}

// Three long beds looping under everything.
export const AMBIENT_BEDS: AmbientSound[] = [
  { name: 'source-tyrantdrone-01-01', volume: 0.1, swell: 0.045 },
  { name: 'cutscene-backloop-01', volume: 0.05, swell: 0.03 },
  { name: 'fishing-village-deep-noize-01', volume: 0.05, swell: 0.07 },
];

// Distant one-off sounds at random gaps.
export const AMBIENT_DISTANT: AmbientSound[] = [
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
export const THOUGHT_SOUNDS: Record<string, string> = {
  aces_low: 'thc-aces-low-01', apocalypse_cop: 'thc-apocalypse-cop-01', boring_cop: 'thc-boring-cop-01',
  the_bow_collector: 'thc-bow-collector-01', caustic_echo: 'thc-caustic-shadow-01', coach_physical_instrument: 'thc-coach-physical-instrument-01',
  guillaume_le_million: 'thc-guillaume-le-million', hobocop: 'thc-hobocop', radical_feminist_agenda: 'thc-radical-feminist-agenda',
  revacholian_nationhood: 'thc-revacholian-nationhood', sorry_cop: 'thc-sorry-cop-01', superstar_cop: 'thc-superstar-cop-01',
  white_mourning: 'thc-white-mourning-01',
};

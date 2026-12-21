// The game's sound: the mixer, the interaction effects, the ambience, the volume
// panel and the spoken voices. Imported in this order, as the one sfx module was.
export { setMuted, isMuted } from './mixer.ts';
export { play, playThought } from './effects.ts';
export type { SoundSet } from '../constants/sounds.ts';
import './ambience.ts';
import './volumePanel.ts';
export { speakLine, voiceLevel } from './voice.ts';

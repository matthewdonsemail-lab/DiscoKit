// Clones every skill's voice for Pocket TTS ahead of time (data/voice/pocket/<skill>.safetensors).
import { resolve } from 'node:path';
import { createLifeGame } from '../engine/index.ts';

const repo = resolve(import.meta.dirname, '..');
const game = createLifeGame({ root: resolve(repo, 'discoelysiumgame'), gameDb: resolve(repo, 'data/disco-api/disco.db'), repo });
const t = Date.now();
const done = await game.warmVoices();
console.log(`[warm] ${done.length} voices ready in ${Math.round((Date.now() - t) / 1000)} s: ${done.join(', ')}`);

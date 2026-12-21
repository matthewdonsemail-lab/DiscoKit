// Starts Kyutai's Pocket TTS server (pocket-tts serve) on port 8765 for the game's voices,
// with HF_TOKEN from this repo's .env.local, so the voice-cloning weights (gated on
// Hugging Face) can download. Without a token it still runs, with the built-in voices.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { localEnv } from '../engine/index.ts';

const repo = resolve(import.meta.dirname, '..');
const token = localEnv(repo, 'HF_TOKEN') ?? localEnv(repo, 'HUGGINGFACE_API_KEY') ?? process.env.HF_TOKEN ?? process.env.HUGGINGFACE_API_KEY;
const exe = process.env.POCKET_TTS_EXE ?? resolve(homedir(), '.local/bin/pocket-tts.exe');
const port = process.env.POCKET_TTS_PORT ?? '8765';
console.log(`[pocket-tts] serving on ${port}, ${token ? 'with' : 'without'} a Hugging Face token (cloning ${token ? 'available once the terms are accepted' : 'off'})`);
// Hidden: started in the background by the game, it must never open a console window.
const child = spawn(exe, ['serve', '--port', port], { stdio: 'inherit', windowsHide: true, env: { ...process.env, ...(token ? { HF_TOKEN: token } : {}) } });
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => child.kill(sig));

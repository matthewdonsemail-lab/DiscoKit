// Live dictation with Parakeet (NVIDIA Parakeet TDT 0.6B v3, ONNX int8, on the CPU): the local
// server in scripts/parakeet_server.py, started hidden the first time it's needed, run with uv
// (the model downloads once, about 660 MB), stopped when it's idle (engine/modelServer). The
// page sends what's been said so far, as 16 kHz mono float32, and gets the words back.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { createModelServer, idleMinutes } from '../modelServer/index.ts';

export type Dictation = {
  // Ready now? If not, it's started (once) and this waits for it, up to a few minutes.
  up(): Promise<boolean>;
  ready(): Promise<boolean>;
  transcribe(audio: ArrayBuffer): Promise<{ text: string; ms?: number }>;
};

export function createDictation(repo: string, url = process.env.PARAKEET_URL ?? 'http://127.0.0.1:8766'): Dictation {
  const server = createModelServer({
    name: 'Parakeet',
    url,
    launch: () => {
      console.log('[dictate] starting Parakeet');
      const uv = process.env.PARAKEET_UV ?? 'uv';
      const child = spawn(uv, ['run', '--python', '3.12', '--with', 'onnx-asr[cpu,hub]', 'python', resolve(repo, 'scripts/parakeet_server.py')], { cwd: repo, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, MODEL_IDLE_MINUTES: String(idleMinutes(repo)) } });
      child.unref();
      return child;
    },
  });
  async function transcribe(audio: ArrayBuffer) {
    const r = await server.send('/transcribe', { method: 'POST', body: audio, headers: { 'Content-Type': 'application/octet-stream' } });
    if (!r.ok) throw new Error(`Parakeet ${r.status}`);
    return JSON.parse(r.body.toString()) as { text: string; ms?: number };
  }
  return { up: server.up, ready: server.ready, transcribe };
}

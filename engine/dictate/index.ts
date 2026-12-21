// Live dictation with Parakeet (NVIDIA Parakeet TDT 0.6B v3, ONNX int8, on the CPU): the local
// server in scripts/parakeet_server.py, started hidden the first time it's needed, run with uv
// (the model downloads once, about 660 MB). The page sends what's been said so far, as 16 kHz
// mono float32, and gets the words back.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { sleep } from '../utils/async.ts';

export type Dictation = {
  // Ready now? If not, it's started (once) and this waits for it, up to a few minutes.
  up(): Promise<boolean>;
  ready(): Promise<boolean>;
  transcribe(audio: ArrayBuffer): Promise<{ text: string; ms?: number }>;
};

export function createDictation(repo: string, url = process.env.PARAKEET_URL ?? 'http://127.0.0.1:8766'): Dictation {
  let starting: Promise<boolean> | null = null;
  const ready = () => fetch(`${url}/health`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok).catch(() => false);
  async function up(): Promise<boolean> {
    if (await ready()) return true;
    starting ??= (async () => {
      console.log('[dictate] starting Parakeet');
      const uv = process.env.PARAKEET_UV ?? 'uv';
      spawn(uv, ['run', '--python', '3.12', '--with', 'onnx-asr[cpu,hub]', 'python', resolve(repo, 'scripts/parakeet_server.py')], { cwd: repo, detached: true, stdio: 'ignore', windowsHide: true }).unref();
      for (let i = 0; i < 150; i++) {
        if (await ready()) return true;
        await sleep(2000);
      }
      return false;
    })().finally(() => (starting = null));
    return starting;
  }
  async function transcribe(audio: ArrayBuffer) {
    const r = await fetch(`${url}/transcribe`, { method: 'POST', body: audio, headers: { 'Content-Type': 'application/octet-stream' } });
    if (!r.ok) throw new Error(`Parakeet ${r.status}`);
    return (await r.json()) as { text: string; ms?: number };
  }
  return { up, ready, transcribe };
}

// The local Kyutai Pocket TTS server: is it up, and if not, start it (scripts/pocketServe.ts)
// hidden and detached, and wait for it, once.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { sleep } from '../utils/async.ts';

export type PocketServer = { up(): Promise<void> };

export function createPocketServer(repo: string, url: string): PocketServer {
  let starting: Promise<void> | null = null;
  const healthy = () => fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok).catch(() => false);
  async function up(): Promise<void> {
    if (await healthy()) return;
    starting ??= (async () => {
      console.log('[voice] pocket: starting Pocket TTS');
      spawn(process.execPath, [resolve(repo, 'scripts/pocketServe.ts')], { cwd: repo, detached: true, stdio: 'ignore', windowsHide: true }).unref();
      for (let i = 0; i < 90 && !(await healthy()); i++) await sleep(2000);
    })().finally(() => (starting = null));
    await starting;
  }
  return { up };
}

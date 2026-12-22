// The local Kyutai Pocket TTS server, started hidden and detached (scripts/pocketServe.ts) when
// a line needs it. How it starts, is shared and stops: engine/modelServer.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { createModelServer, idleMinutes, type ModelServer } from '../modelServer/index.ts';

export function createPocketServer(repo: string, url: string): ModelServer {
  return createModelServer({
    name: 'Pocket TTS',
    url,
    launch: () => {
      console.log('[voice] pocket: starting Pocket TTS');
      const child = spawn(process.execPath, [resolve(repo, 'scripts/pocketServe.ts')], { cwd: repo, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, MODEL_IDLE_MINUTES: String(idleMinutes(repo)) } });
      child.unref();
      return child;
    },
  });
}

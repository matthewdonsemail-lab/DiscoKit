// A local model server (Pocket TTS, Parakeet): started when something needs it, shared by
// everything that does, and asked again if it stopped in between. The server's own launcher
// takes the port before it loads the model and stops it when it's idle (scripts/pocketServe.ts,
// scripts/parakeet_server.py), so at most one copy is ever loaded and it leaves memory even
// after the game has closed. The rules are in plans/engine/modelServer/up.md.
import type { ChildProcess } from 'node:child_process';
import { localEnv } from '../utils/env.ts';
import { sleep } from '../utils/async.ts';

export type ModelReply = { ok: boolean; status: number; body: Buffer };
export type ModelServer = {
  // Loaded and answering, right now?
  ready(): Promise<boolean>;
  // Ready, starting it if it has to. false if it can't start.
  up(): Promise<boolean>;
  // A request, answered in full. If the server stops before it has answered, it's started again.
  send(path: string, init: RequestInit): Promise<ModelReply>;
  // The same, handing the answer over as it arrives. If it breaks off part way, read is
  // called again with a new one, from its start.
  ask<T>(path: string, init: RequestInit, read: (r: Response) => Promise<T>): Promise<T>;
};

const TRIES = 4;

// Thrown while reading an answer: a fault that asking again wouldn't mend.
export class Final extends Error {}

// Minutes a model stays loaded with nothing to do (MODEL_IDLE_MINUTES in .env.local).
export function idleMinutes(repo: string): number {
  const n = Number(localEnv(repo, 'MODEL_IDLE_MINUTES') ?? process.env.MODEL_IDLE_MINUTES);
  return n > 0 ? n : 5;
}

// launch starts the server's launcher. It exits with 0 if another one already has the port.
export function createModelServer(o: { name: string; url: string; launch: () => ChildProcess; waitMs?: number; pollMs?: number }): ModelServer {
  const { name, url, launch, waitMs = 300_000, pollMs = 500 } = o;
  let starting: Promise<boolean> | null = null;

  // ready; busy: something has the port but isn't ready; gone: nothing has it.
  const look = (): Promise<'ready' | 'busy' | 'gone'> =>
    fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) })
      .then((r) => (r.ok ? 'ready' as const : 'busy' as const))
      .catch((e: unknown) => ((e as Error).name === 'TimeoutError' ? 'busy' : 'gone'));
  const ready = async () => (await look()) === 'ready';

  async function start(): Promise<boolean> {
    let failed = false;
    let left = false; // the launcher found the port taken and exited
    const go = () => {
      left = false;
      const child = launch();
      child.once('error', () => (failed = true));
      child.once('exit', (code) => (code === 0 ? (left = true) : (failed = true)));
    };
    go();
    for (const until = Date.now() + waitMs; Date.now() < until && !failed; ) {
      const now = await look();
      if (now === 'ready') return true;
      if (now === 'gone' && left) go(); // the one that had the port has stopped since
      await sleep(pollMs);
    }
    return ready();
  }

  async function up(): Promise<boolean> {
    if (await ready()) return true;
    starting ??= start().finally(() => (starting = null));
    return starting;
  }

  const send = (path: string, init: RequestInit): Promise<ModelReply> =>
    ask(path, init, async (r) => ({ ok: r.ok, status: r.status, body: Buffer.from(await r.arrayBuffer()) }));

  async function ask<T>(path: string, init: RequestInit, read: (r: Response) => Promise<T>): Promise<T> {
    let why = "it didn't start";
    for (let i = 0; i < TRIES; i++) {
      // One that's going down can still say it's ready for a moment: give it time to be gone.
      if (i) await sleep(250 * 2 ** i);
      if (!(await up())) break;
      try {
        const r = await fetch(`${url}${path}`, init);
        if (r.status !== 503) return await read(r);
        await r.body?.cancel();
        why = 'it was stopping';
      } catch (e) {
        if (e instanceof Final) throw e;
        why = e instanceof Error ? e.message : String(e);
      }
    }
    throw new Error(`${name} isn't running at ${url} (${why})`);
  }

  return { ready, up, send, ask };
}

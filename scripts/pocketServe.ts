// Runs Kyutai's Pocket TTS (pocket-tts serve) for the game's voices, on port 8765. This small
// front takes the port first, so a second one exits before it loads anything; then it loads the
// model on a port of its own, passes requests through, and stops it all after MODEL_IDLE_MINUTES
// (5) with nothing to say, never in the middle of a line.
// HF_TOKEN from this repo's .env.local lets the voice-cloning weights (gated on Hugging Face)
// download; without it, it still runs with the built-in voices. The model runs in int8, which
// takes about a quarter less CPU; POCKET_TTS_QUANTIZE=0 goes back to full precision.
import { execFileSync, spawn } from 'node:child_process';
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as createSocket, type AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { localEnv } from '../engine/utils/env.ts';
import { idleMinutes } from '../engine/modelServer/index.ts';

const repo = resolve(import.meta.dirname, '..');
const token = localEnv(repo, 'HF_TOKEN') ?? localEnv(repo, 'HUGGINGFACE_API_KEY') ?? process.env.HF_TOKEN ?? process.env.HUGGINGFACE_API_KEY;
const quantize = (localEnv(repo, 'POCKET_TTS_QUANTIZE') ?? process.env.POCKET_TTS_QUANTIZE) !== '0';
const exe = process.env.POCKET_TTS_EXE ?? resolve(homedir(), '.local/bin/pocket-tts.exe');
const port = Number(process.env.POCKET_TTS_PORT ?? 8765);
const idleMs = idleMinutes(repo) * 60_000;

let model: { pid?: number; port: number } | null = null;
let ready = false;
let stopping = false;
let running = 0; // lines being spoken
let used = Date.now();

function stop(why: string, code = 0): never {
  stopping = true;
  console.log(`[pocket-tts] stopping: ${why}`);
  // The exe starts Python as a child of its own: end the whole tree.
  if (model?.pid) {
    try {
      if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(model.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      else process.kill(model.pid);
    } catch {} // already gone
  }
  process.exit(code);
}

function pass(req: IncomingMessage, res: ServerResponse): void {
  if (!ready || stopping) {
    res.writeHead(503).end();
    return;
  }
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"healthy"}');
    return;
  }
  // A turn is being written: a line is on its way, so don't go to sleep now.
  if (req.url === '/keep') {
    used = Date.now();
    res.writeHead(200).end();
    return;
  }
  running++;
  res.once('close', () => {
    running--;
    used = Date.now();
  });
  const up = request({ host: '127.0.0.1', port: model!.port, method: req.method, path: req.url, headers: req.headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.on('error', () => res.destroy());
    r.pipe(res);
  });
  up.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(503).end()));
  res.once('close', () => up.destroy()); // nobody's listening any more: stop speaking
  req.pipe(up);
}

const freePort = () =>
  new Promise<number>((ok, no) => {
    const s = createSocket().once('error', no);
    s.listen(0, '127.0.0.1', () => {
      const { port: p } = s.address() as AddressInfo;
      s.close(() => ok(p));
    });
  });

const front = createServer(pass);
front.once('error', (e: NodeJS.ErrnoException) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.log(`[pocket-tts] ${port} is taken: one is running already`);
  process.exit(0);
});
front.listen(port, 'localhost', async () => {
  const inner = await freePort();
  console.log(`[pocket-tts] serving on ${port}, ${quantize ? 'int8' : 'full precision'}, ${token ? 'with' : 'without'} a Hugging Face token (cloning ${token ? 'available once the terms are accepted' : 'off'})`);
  // Hidden: started in the background by the game, it must never open a console window.
  const child = spawn(exe, ['serve', '--host', '127.0.0.1', '--port', String(inner), ...(quantize ? ['--quantize'] : [])], { stdio: 'inherit', windowsHide: true, env: { ...process.env, ...(token ? { HF_TOKEN: token } : {}) } });
  model = { pid: child.pid, port: inner };
  child.once('error', (e) => stop(e.message, 1));
  child.once('exit', (code) => stop(`the model exited (${code})`, 1));
  while (!ready) {
    ready = await fetch(`http://127.0.0.1:${inner}/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok).catch(() => false);
    if (!ready) await new Promise((ok) => setTimeout(ok, 250));
  }
  used = Date.now();
  setInterval(() => {
    if (running === 0 && Date.now() - used >= idleMs) stop('idle');
  }, Math.min(5000, idleMs / 4));
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => stop(sig));

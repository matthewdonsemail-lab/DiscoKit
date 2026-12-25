// One turn, streamed as it happens: one JSON event per line (check, thinking, voice,
// audio, thought, options, error), so the page can show each the moment it's ready.
// GET picks the turn in progress up again after a reload: what's happened so far, then the rest.
import { randomUUID } from 'node:crypto';
import { runLive, allHeard, attach, liveTurn, makeWay, playing, steer } from '~/server/live';
import { lineUp } from '~/server/reload';
import { logStatus } from '../../../../../engine/index.ts';
import { game, repo } from '~/server/game';

// Said while nothing is happening, so nothing between here and the page takes it for finished.
const BEAT = 15_000;
const HEADERS = { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' };

// The turn's events, one a line; null is its end. The page can go away at any time: the turn
// carries on for whoever comes back, which is what its id is for.
function stream(start: (send: (e: unknown) => void) => void | Promise<void>, id: string) {
  const encoder = new TextEncoder();
  let beat: ReturnType<typeof setInterval> | undefined;
  let open = true;
  const shut = () => { open = false; clearInterval(beat); };
  return new Response(new ReadableStream({
    start(controller) {
      const put = (text: string) => { if (open) try { controller.enqueue(encoder.encode(text)); } catch { shut(); } };
      beat = setInterval(() => put('\n'), BEAT);
      // Not waited for: a cancel is only heard once this has returned.
      void Promise.resolve(start((e) => {
        if (e !== null) return put(JSON.stringify(e) + '\n');
        if (open) { shut(); controller.close(); }
      })).catch(() => {});
    },
    cancel: shut,
  }), { headers: { ...HEADERS, 'X-Turn': id } });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  // No log yet (not installed here, not signed in): nothing to read your life from. The page
  // asks you to sign in with log, and nothing is sent to SubQ.
  if (logStatus(repo).mode === 'none') return new Response(JSON.stringify({ type: 'needLog' }) + '\n', { headers: HEADERS });
  // The first line after a restart, already being said on another screen: it's followed there.
  await makeWay(cutOf(body.cut));
  if (playing() && body.reload) return new Response('', { headers: HEADERS });
  if (playing()) return new Response(JSON.stringify({ type: 'error', error: 'a turn is already playing on your other screen.' }) + '\n', { headers: HEADERS });
  const id = randomUUID();
  return stream(async (send) => {
    await runLive(body, send, id);
    lineUp(); // it may have changed itself: it restarts once this has been heard
  }, id);
}

// The turn he cut in on, and how many of its lines he'd heard.
function cutOf(cut: unknown): { id: string; heard: number } | undefined {
  const { id, heard } = (cut ?? {}) as { id?: unknown; heard?: unknown };
  return typeof id === 'string' && Number.isInteger(heard) && (heard as number) > 0 ? { id, heard: heard as number } : undefined;
}

// Something he says while a turn is going: to whoever is working on it now, or to the voices as
// they talk (heard: how many lines he'd heard). done: the last line of that turn has been said.
export async function PUT(request: Request) {
  const { say, heard, done } = (await request.json().catch(() => ({}))) as { say?: unknown; heard?: unknown; done?: unknown };
  if (typeof done === 'string') allHeard(done);
  return Response.json({ taken: typeof say === 'string' && steer(say, Number.isInteger(heard) && (heard as number) > 0 ? (heard as number) : undefined) });
}

// What the page measured once the last line was said: kept with the turn's timing.
export async function PATCH(request: Request) {
  const { steps } = (await request.json().catch(() => ({}))) as { steps?: unknown };
  game.heard(steps);
  return new Response(null, { status: 204 });
}

// ?peek=1: is a turn being written, and from which line. ?id=…&after=n: that turn from its nth
// event on, for a page whose connection dropped (lib/turnStream.ts).
export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams;
  if (asked.get('peek')) return Response.json(liveTurn());
  const id = asked.get('id') ?? '';
  const early: unknown[] = [];
  let send = (e: unknown): void => { early.push(e); }; // until the stream is open
  const on = attach((e) => send(e), { id, after: Number(asked.get('after')) || 0 });
  if (!on) return new Response('', { status: id ? 404 : 200, headers: HEADERS });
  return stream((to) => { early.forEach(to); send = to; }, on);
}

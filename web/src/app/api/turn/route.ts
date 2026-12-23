// One turn, streamed as it happens: one JSON event per line (check, thinking, voice,
// audio, thought, options, error), so the page can show each the moment it's ready.
// GET picks the turn in progress up again after a reload: what's happened so far, then the rest.
import { runLive, attach, liveTurn, playing } from '~/server/live';
import { lineUp } from '~/server/reload';
import { logStatus } from '../../../../../engine/index.ts';
import { game, repo } from '~/server/game';

const HEADERS = { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const encoder = new TextEncoder();
  // No log yet (not installed here, not signed in): nothing to read your life from. The page
  // asks you to sign in with log, and nothing is sent to SubQ.
  if (logStatus(repo).mode === 'none') return new Response(JSON.stringify({ type: 'needLog' }) + '\n', { headers: HEADERS });
  // The first line after a restart, already being said on another screen: it's followed there.
  if (playing() && body.reload) return new Response('', { headers: HEADERS });
  if (playing()) return new Response(JSON.stringify({ type: 'error', error: 'a turn is already playing on your other screen.' }) + '\n', { headers: HEADERS });
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      await runLive(body, (event) => {
        if (!open) return;
        if (event === null) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
        } catch {
          open = false; // the page went away; the turn carries on for whoever comes back
        }
      });
      if (open) controller.close();
      lineUp(); // it may have changed itself: it restarts once this has been heard
    },
  });
  return new Response(stream, { headers: HEADERS });
}

// What the page measured once the last line was said: kept with the turn's timing.
export async function PATCH(request: Request) {
  const { steps } = (await request.json().catch(() => ({}))) as { steps?: unknown };
  game.heard(steps);
  return new Response(null, { status: 204 });
}

export async function GET(request: Request) {
  // ?peek=1: is a turn being written, and from which line.
  if (new URL(request.url).searchParams.get('peek')) return Response.json(liveTurn());
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      let open = true;
      const ok = attach((event) => {
        if (!open) return;
        try {
          if (event === null) {
            open = false;
            return controller.close();
          }
          controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
        } catch {
          open = false;
        }
      });
      if (!ok) controller.close();
    },
  });
  return new Response(stream, { headers: HEADERS });
}

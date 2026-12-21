// One turn, streamed as it happens: one JSON event per line (check, thinking, voice,
// audio, thought, options, error), so the page can show each the moment it's ready.
// GET picks the turn in progress up again after a reload: what's happened so far, then the rest.
import { runLive, attach, liveTurn } from '~/server/live';

const HEADERS = { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const encoder = new TextEncoder();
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
    },
  });
  return new Response(stream, { headers: HEADERS });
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

// What's happening in the game, streamed to every screen it's open on (server/screens.ts).
import { watchScreen } from '~/server/screens';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const page = new URL(request.url).searchParams.get('page') ?? '';
  const encoder = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream({
    start(controller) {
      let unwatch = () => {};
      let beat: ReturnType<typeof setInterval> | null = null;
      stop = () => {
        if (beat) clearInterval(beat);
        unwatch();
        try { controller.close(); } catch {}
      };
      const send = (text: string) => { try { controller.enqueue(encoder.encode(text)); } catch { stop(); } };
      unwatch = watchScreen((e) => send(`data: ${JSON.stringify(e)}\n\n`), page);
      beat = setInterval(() => send('data: {"type":"beat"}\n\n'), 15_000);
      request.signal.addEventListener('abort', () => stop());
    },
    cancel: () => stop(),
  });
  // no-transform: compressing it would hold each event back.
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' } });
}

// Live dictation (engine/dictate): GET starts Parakeet if it isn't running and says whether
// it's ready; POST sends the audio said so far (16 kHz mono float32) and gets the words. Only
// from this computer, and only from DiscoKit's own page.
import { createDictation, type Dictation } from '../../../../../engine/index.ts';
import { repo } from '~/server/game';

export const dynamic = 'force-dynamic';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '::ffff:127.0.0.1']);
const forwardedFrom = (request: Request): string[] => (request.headers.get('x-forwarded-for') ?? '').split(',').map((a) => a.trim()).filter(Boolean);
function refused(request: Request): Response | null {
  const url = new URL(request.url);
  const local = LOOPBACK.has(url.hostname) && forwardedFrom(request).every((a) => LOOPBACK.has(a));
  if (!local) return Response.json({ error: 'Dictation only works on the computer DiscoKit runs on' }, { status: 403 });
  if (request.method === 'POST' && request.headers.get('origin') !== url.origin) return Response.json({ error: 'Refused' }, { status: 403 });
  return null;
}

const g = globalThis as { __dictation?: Dictation };
const dictation = () => (g.__dictation ??= createDictation(repo));

export async function GET(request: Request) {
  const no = refused(request);
  if (no) return no;
  const d = dictation();
  if (await d.ready()) return Response.json({ ready: true });
  void d.up(); // starting; the page asks again
  return Response.json({ ready: false });
}

export async function POST(request: Request) {
  const no = refused(request);
  if (no) return no;
  const d = dictation();
  if (!(await d.ready())) {
    void d.up();
    return Response.json({ ready: false }, { status: 503 });
  }
  try {
    return Response.json(await d.transcribe(await request.arrayBuffer()));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

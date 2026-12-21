// The Settings screen's environment section: read and change the settings in .env.local.
// Only from this computer, and only from DiscoKit's own page (another site in your browser
// can't post here). Secrets are never sent back, only whether they're set.
import { ENV_SETTINGS, readEnvSettings, writeEnvSettings } from '../../../../../engine/index.ts';
import { repo } from '~/server/game';

export const dynamic = 'force-dynamic';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '::ffff:127.0.0.1']);

// Every address the request came through, as forwarded (Next's own server adds this header).
const forwardedFrom = (request: Request): string[] => (request.headers.get('x-forwarded-for') ?? '').split(',').map((a) => a.trim()).filter(Boolean);

function refused(request: Request, write: boolean): Response | null {
  const url = new URL(request.url);
  const local = LOOPBACK.has(url.hostname) && forwardedFrom(request).every((a) => LOOPBACK.has(a));
  if (!local) return Response.json({ error: 'Settings can only be changed on the computer DiscoKit runs on' }, { status: 403 });
  if (write) {
    const origin = request.headers.get('origin');
    if (origin !== url.origin || !request.headers.get('content-type')?.includes('application/json')) return Response.json({ error: 'Refused' }, { status: 403 });
  }
  return null;
}

export function GET(request: Request) {
  return refused(request, false) ?? Response.json({ settings: ENV_SETTINGS, values: readEnvSettings(repo) });
}

export async function POST(request: Request) {
  const no = refused(request, true);
  if (no) return no;
  const body = (await request.json().catch(() => null)) as { changes?: Record<string, string> } | null;
  if (!body?.changes || typeof body.changes !== 'object') return Response.json({ error: 'Nothing to change' }, { status: 400 });
  try {
    return Response.json({ settings: ENV_SETTINGS, values: writeEnvSettings(repo, body.changes) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}

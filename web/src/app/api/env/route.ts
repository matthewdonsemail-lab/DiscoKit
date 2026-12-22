// The Settings screen's environment section: read and change the settings in .env.local.
// Only from this computer, and only from DiscoKit's own page (another site in your browser
// can't post here). Secrets are never sent back, only whether they're set.
import { ENV_SETTINGS, readEnvSettings, writeEnvSettings } from '../../../../../engine/index.ts';
import { repo } from '~/server/game';
import { refused } from '~/server/localOnly';

export const dynamic = 'force-dynamic';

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

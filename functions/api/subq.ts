// A turn's call to SubQ Savant, with the player's own key (from their settings, sent with the
// call, never kept). Passed straight through.
import { SUBQ_URL, json, sameOrigin, type Context } from '../_lib/env.ts';

export async function onRequestPost({ request }: Context): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: 'Refused' }, 403);
  const key = request.headers.get('x-subq-key');
  if (!key) return json({ error: 'Put your SubQ API key in Settings first' }, 400);
  const res = await fetch(SUBQ_URL, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: request.body });
  return new Response(res.body, { status: res.status, headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' } });
}

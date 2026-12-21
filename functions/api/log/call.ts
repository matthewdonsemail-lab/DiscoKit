// The player's log, through log's hosted server (their log.db lives on their log machine):
// one read tool, as them. Only the reading tools the game needs are let through.
import { json, sameOrigin, type Context } from '../../_lib/env.ts';
import { callTool, freshTokens } from '../../_lib/log.ts';

const ALLOWED = new Set(['search', 'saidBy', 'people', 'peopleShow', 'accountsList', 'reportData']);

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: 'Refused' }, 403);
  const body = (await request.json().catch(() => null)) as { name?: string; arguments?: Record<string, unknown> } | null;
  if (!body?.name || !ALLOWED.has(body.name)) return json({ error: `Not a tool the game reads with: ${body?.name}` }, 400);
  const { tokens, cookie } = await freshTokens(request, env);
  const headers: Record<string, string> = cookie ? { 'Set-Cookie': cookie } : {};
  if (!tokens) return json({ error: 'Not signed in with log', signedOut: true }, 401, headers);
  const out = await callTool(tokens.accessToken, body.name, { json: true, ...(body.arguments ?? {}) });
  return json(out, out.status === 401 ? 401 : 200, headers);
}

// Sign out of log: the sealed tokens are dropped.
import { json, sameOrigin, type Context } from '../../_lib/env.ts';
import { tokensCookie } from '../../_lib/log.ts';

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: 'Refused' }, 403);
  return json({ mode: 'none', local: false, signedIn: false }, 200, { 'Set-Cookie': await tokensCookie(request, env, null) });
}

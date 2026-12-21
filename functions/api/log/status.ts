// Signed in with log? (On the web there's never log on this computer.)
import { json, type Context } from '../../_lib/env.ts';
import { readTokens } from '../../_lib/log.ts';

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const signedIn = !!(await readTokens(request, env));
  return json({ mode: signedIn ? 'hosted' : 'none', local: false, signedIn });
}

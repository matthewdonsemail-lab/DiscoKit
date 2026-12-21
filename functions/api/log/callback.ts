// Back from log: the code is swapped for the player's tokens (kept sealed in a cookie), then
// back to the game, which goes on to the shots and the tour.
import { LOG_MCP, type Context } from '../../_lib/env.ts';
import { cookieOf, setCookie, unseal } from '../../_lib/seal.ts';
import { tokenRequest, tokensCookie } from '../../_lib/log.ts';
import { PENDING_COOKIE } from './signin.ts';

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const url = new URL(request.url);
  const back = (outcome: string, reason?: string, cookies: string[] = []) => {
    const to = new URL('/', url);
    to.searchParams.set('log', outcome);
    if (reason) to.searchParams.set('reason', reason.slice(0, 160));
    const headers = new Headers({ Location: to.toString() });
    for (const c of [setCookie(request, PENDING_COOKIE, '', 0, '/api/log'), ...cookies]) headers.append('Set-Cookie', c);
    return new Response(null, { status: 302, headers });
  };
  const error = url.searchParams.get('error');
  if (error) return back('error', url.searchParams.get('error_description') ?? (error === 'access_denied' ? 'You didn’t approve DiscoKit' : error));
  const pending = await unseal<{ state: string; verifier: string; redirectUri: string }>(env.COOKIE_SECRET, cookieOf(request, PENDING_COOKIE));
  const code = url.searchParams.get('code');
  if (!pending || !code || url.searchParams.get('state') !== pending.state) return back('error', 'The sign-in expired; try again');
  try {
    const tokens = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: pending.redirectUri, code_verifier: pending.verifier, client_id: env.LOG_CLIENT_ID, resource: LOG_MCP });
    return back('signedIn', undefined, [await tokensCookie(request, env, tokens)]);
  } catch (e) {
    return back('error', (e as Error).message);
  }
}

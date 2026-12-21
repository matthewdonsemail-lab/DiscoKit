// "Sign in with log": off to log's own sign-in (Google, GitHub or an email code) and its screen
// to approve DiscoKit, with PKCE; what's needed to finish is kept in a short sealed cookie.
import { LOG_MCP, LOG_ORIGIN, type Context } from '../../_lib/env.ts';
import { seal, setCookie } from '../../_lib/seal.ts';

export const PENDING_COOKIE = 'dkLogPending';
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => b64(crypto.getRandomValues(new Uint8Array(n)));

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const redirectUri = new URL('/api/log/callback', request.url).toString();
  const verifier = random(48);
  const state = random(16);
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const url = new URL(`${LOG_ORIGIN}/oauth/authorize`);
  for (const [k, v] of Object.entries({ response_type: 'code', client_id: env.LOG_CLIENT_ID, redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: 'S256', scope: 'log:read', state, resource: LOG_MCP })) url.searchParams.set(k, v);
  const pending = await seal(env.COOKIE_SECRET, { state, verifier, redirectUri });
  return new Response(null, { status: 302, headers: { Location: url.toString(), 'Set-Cookie': setCookie(request, PENDING_COOKIE, pending, 600, '/api/log') } });
}

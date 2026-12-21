// "Sign in with log": DiscoKit registers itself with log's OAuth server once (a public
// client), sends you to log's own sign-in (Google, GitHub or an email code) and its screen
// to approve DiscoKit, and swaps the code it comes back with for tokens. Refreshes them
// when they're about to run out.
import { HOSTED_MCP, HOSTED_ORIGIN, CLIENT_NAME, REFRESH_EARLY_MS, SCOPE } from './constants.ts';
import { challengeOf, randomToken } from './pkce.ts';
import { readAuth, saveClient, saveTokens } from './store.ts';
import type { OAuthServer, PendingSignIn, Tokens } from './types.ts';

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

const asRecord = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});

async function json(res: Response, what: string): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!res.ok) throw new Error(`log ${what}: ${res.status} ${text.slice(0, 200)}`);
  try {
    return asRecord(JSON.parse(text));
  } catch {
    throw new Error(`log ${what}: not JSON`);
  }
}

// log's OAuth endpoints, from its discovery document (the usual paths if that fails).
let server: Promise<OAuthServer> | null = null;
function oauthServer(): Promise<OAuthServer> {
  server ??= (async () => {
    const fallback: OAuthServer = {
      authorization_endpoint: `${HOSTED_ORIGIN}/oauth/authorize`,
      token_endpoint: `${HOSTED_ORIGIN}/oauth/token`,
      registration_endpoint: `${HOSTED_ORIGIN}/oauth/register`,
    };
    try {
      const doc = await json(await fetch(`${HOSTED_ORIGIN}/.well-known/oauth-authorization-server`), 'discovery');
      const pick = (k: keyof OAuthServer) => (typeof doc[k] === 'string' ? (doc[k] as string) : fallback[k]);
      return { authorization_endpoint: pick('authorization_endpoint'), token_endpoint: pick('token_endpoint'), registration_endpoint: pick('registration_endpoint') };
    } catch {
      return fallback;
    }
  })();
  server.catch(() => (server = null));
  return server;
}

// DiscoKit's client id for this redirect address, registered with log the first time.
async function clientFor(repo: string, redirectUri: string): Promise<string> {
  const known = readAuth(repo).clients.find((c) => c.redirectUri === redirectUri);
  if (known) return known.clientId;
  const { registration_endpoint } = await oauthServer();
  const body = await json(
    await fetch(registration_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_name: CLIENT_NAME, redirect_uris: [redirectUri], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], scope: SCOPE }),
    }),
    'registration',
  );
  if (typeof body.client_id !== 'string') throw new Error('log registration: no client_id');
  saveClient(repo, { clientId: body.client_id, redirectUri });
  return body.client_id;
}

// Where to send you to sign in, and what to keep until you come back.
export async function startSignIn(repo: string, redirectUri: string): Promise<{ url: string; pending: PendingSignIn }> {
  const clientId = await clientFor(repo, redirectUri);
  const { authorization_endpoint } = await oauthServer();
  const pending: PendingSignIn = { state: randomToken(16), verifier: randomToken(48), redirectUri, clientId };
  const url = new URL(authorization_endpoint);
  for (const [k, v] of Object.entries({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: challengeOf(pending.verifier),
    code_challenge_method: 'S256',
    scope: SCOPE,
    state: pending.state,
    resource: HOSTED_MCP,
  }))
    url.searchParams.set(k, v);
  return { url: url.toString(), pending };
}

const toTokens = (t: TokenResponse, previous?: Tokens | null): Tokens => ({
  accessToken: t.access_token,
  refreshToken: t.refresh_token ?? previous?.refreshToken,
  expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000,
  scope: t.scope,
});

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const { token_endpoint } = await oauthServer();
  const body = await json(await fetch(token_endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) }), 'token');
  if (typeof body.access_token !== 'string') throw new Error('log token: no access_token');
  return body as unknown as TokenResponse;
}

// Back from log with a code: swap it for tokens and keep them.
export async function finishSignIn(repo: string, pending: PendingSignIn, code: string, state: string): Promise<void> {
  if (state !== pending.state) throw new Error('The sign-in came back with the wrong state; try again');
  const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: pending.redirectUri, code_verifier: pending.verifier, client_id: pending.clientId, resource: HOSTED_MCP });
  saveTokens(repo, toTokens(t));
}

// A good access token, refreshed if it's about to run out; null if you're not signed in
// (or the refresh was refused, which signs you out).
export async function accessToken(repo: string): Promise<string | null> {
  const { tokens, clients } = readAuth(repo);
  if (!tokens) return null;
  if (tokens.expiresAt - REFRESH_EARLY_MS > Date.now()) return tokens.accessToken;
  const clientId = clients.at(-1)?.clientId;
  if (!tokens.refreshToken || !clientId) return null;
  try {
    const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tokens.refreshToken, client_id: clientId, resource: HOSTED_MCP });
    const next = toTokens(t, tokens);
    saveTokens(repo, next);
    return next.accessToken;
  } catch (e) {
    console.error('[log] refreshing the sign-in failed; signed out:', (e as Error).message);
    saveTokens(repo, null);
    return null;
  }
}

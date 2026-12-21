// The player's log sign-in, kept in a sealed cookie: tokens from log's OAuth server, refreshed
// when they're about to run out, and calls to log's hosted server with them.
import { LOG_MCP, LOG_ORIGIN, type Env } from './env.ts';
import { cookieOf, seal, setCookie, unseal } from './seal.ts';

export const TOKENS_COOKIE = 'dkLog';
const THIRTY_DAYS = 30 * 24 * 3600;

export interface Tokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
}

export const readTokens = (request: Request, env: Env) => unseal<Tokens>(env.COOKIE_SECRET, cookieOf(request, TOKENS_COOKIE));

export async function tokensCookie(request: Request, env: Env, tokens: Tokens | null): Promise<string> {
  return tokens ? setCookie(request, TOKENS_COOKIE, await seal(env.COOKIE_SECRET, tokens), THIRTY_DAYS) : setCookie(request, TOKENS_COOKIE, '', 0);
}

export async function tokenRequest(params: Record<string, string>): Promise<Tokens> {
  const res = await fetch(`${LOG_ORIGIN}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  const body = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !body.access_token) throw new Error(`log sign-in: ${body.error ?? res.status}`);
  return { accessToken: body.access_token, refreshToken: body.refresh_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
}

// A usable token, refreshed if it's nearly out (the new cookie to set comes back with it).
export async function freshTokens(request: Request, env: Env): Promise<{ tokens: Tokens | null; cookie?: string }> {
  const tokens = await readTokens(request, env);
  if (!tokens) return { tokens: null };
  if (tokens.expiresAt - 60_000 > Date.now()) return { tokens };
  if (!tokens.refreshToken) return { tokens: null, cookie: await tokensCookie(request, env, null) };
  try {
    const next = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tokens.refreshToken, client_id: env.LOG_CLIENT_ID, resource: LOG_MCP });
    next.refreshToken ??= tokens.refreshToken;
    return { tokens: next, cookie: await tokensCookie(request, env, next) };
  } catch {
    return { tokens: null, cookie: await tokensCookie(request, env, null) };
  }
}

// One tool on log's hosted server (JSON-RPC tools/call), as the player. Its text comes back.
export async function callTool(token: string, name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean; status: number }> {
  const res = await fetch(LOG_MCP, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  if (res.status === 401) return { text: 'Signed out of log', isError: true, status: 401 };
  const body = (await res.json().catch(() => null)) as { result?: { isError?: boolean; content?: { text?: string }[] }; error?: { message?: string } } | null;
  if (!body?.result) return { text: body?.error?.message ?? `log answered ${res.status}`, isError: true, status: 502 };
  return { text: (body.result.content ?? []).map((c) => c.text ?? '').join(''), isError: !!body.result.isError, status: 200 };
}

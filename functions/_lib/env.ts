// What the Functions get from Cloudflare: the client DiscoKit registered with log, and the
// secret the cookies are sealed with. Set on the Pages project (wrangler pages secret put).
export interface Env {
  LOG_CLIENT_ID: string;
  COOKIE_SECRET: string;
}

// The minimal shape of a Pages Function's context.
export interface Context {
  request: Request;
  env: Env;
}

export const LOG_ORIGIN = 'https://mcp.listeningkit.com';
export const LOG_MCP = `${LOG_ORIGIN}/mcp`;
export const SUBQ_URL = 'https://api.subq.ai/v1/chat/completions';

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

// Calls that change something only from DiscoKit's own page (another site can't post here
// with the player's cookie).
export const sameOrigin = (request: Request): boolean => request.headers.get('origin') === new URL(request.url).origin;

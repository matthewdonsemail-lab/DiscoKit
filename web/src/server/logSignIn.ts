// "Sign in with log", on the server: where log sends you back to, and the sign-in under way,
// kept in a short-lived httpOnly cookie between leaving for log and coming back.
import type { PendingSignIn } from '../../../engine/index.ts';

export const PENDING_COOKIE = 'discokitLogSignIn';
const TEN_MINUTES = 600;

// log sends you back here; registered with log as DiscoKit's redirect address.
export const callbackUrl = (request: Request): string => new URL('/api/log/callback', request.url).toString();

export function pendingCookie(pending: PendingSignIn): string {
  const value = Buffer.from(JSON.stringify(pending)).toString('base64url');
  return `${PENDING_COOKIE}=${value}; Path=/api/log; HttpOnly; SameSite=Lax; Max-Age=${TEN_MINUTES}`;
}

export const clearPendingCookie = `${PENDING_COOKIE}=; Path=/api/log; HttpOnly; SameSite=Lax; Max-Age=0`;

export function readPending(request: Request): PendingSignIn | null {
  const raw = request.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${PENDING_COOKIE}=`))?.slice(PENDING_COOKIE.length + 1);
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as PendingSignIn;
  } catch {
    return null;
  }
}

// Back to the game, saying how the sign-in went (the onboarding reads ?log=).
export function backToGame(request: Request, outcome: 'signedIn' | 'error', reason?: string): Response {
  const url = new URL('/', request.url);
  url.searchParams.set('log', outcome);
  if (reason) url.searchParams.set('reason', reason.slice(0, 160));
  return new Response(null, { status: 302, headers: { Location: url.toString(), 'Set-Cookie': clearPendingCookie } });
}

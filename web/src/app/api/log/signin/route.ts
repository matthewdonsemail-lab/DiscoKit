// "Sign in with log": off to log's own sign-in and its screen to approve DiscoKit.
import { startSignIn } from '../../../../../../engine/index.ts';
import { repo } from '~/server/game';
import { backToGame, callbackUrl, pendingCookie } from '~/server/logSignIn';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { url, pending } = await startSignIn(repo, callbackUrl(request));
    return new Response(null, { status: 302, headers: { Location: url, 'Set-Cookie': pendingCookie(pending) } });
  } catch (e) {
    console.error('[log] sign-in could not start:', e);
    return backToGame(request, 'error', 'log could not be reached; try again in a moment');
  }
}

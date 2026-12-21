// Back from log: the code it gave is swapped for your tokens, then back to the game.
import { finishSignIn } from '../../../../../../engine/index.ts';
import { repo } from '~/server/game';
import { backToGame, readPending } from '~/server/logSignIn';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const error = params.get('error');
  if (error) return backToGame(request, 'error', params.get('error_description') ?? (error === 'access_denied' ? 'You didn’t approve DiscoKit' : error));
  const code = params.get('code');
  const state = params.get('state');
  const pending = readPending(request);
  if (!code || !state || !pending) return backToGame(request, 'error', 'The sign-in expired; try again');
  try {
    await finishSignIn(repo, pending, code, state);
    return backToGame(request, 'signedIn');
  } catch (e) {
    console.error('[log] sign-in failed:', e);
    return backToGame(request, 'error', (e as Error).message);
  }
}

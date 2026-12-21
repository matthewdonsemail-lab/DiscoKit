// How the game reaches your messages: log on this computer, hosted log (signed in), or neither.
import { logStatus } from '../../../../../../engine/index.ts';
import { repo } from '~/server/game';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(logStatus(repo));
}

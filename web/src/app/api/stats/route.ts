// Your character: skill levels from your messages (lifeStats.js), any you've set,
// with your thoughts' effects, and the Thought Cabinet. ?fresh=1 recomputes.
import { game } from '~/server/game';

export async function GET(request: Request) {
  return Response.json(game.stats({ fresh: new URL(request.url).searchParams.get('fresh') === '1' }));
}

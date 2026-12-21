// Forget a thought: out of your cabinet, for a skill point, as in the game.
import { game } from '~/server/game';

export async function POST(request: Request) {
  const { id } = await request.json().catch(() => ({ id: '' }));
  return Response.json(game.forgetThought(String(id ?? '')));
}

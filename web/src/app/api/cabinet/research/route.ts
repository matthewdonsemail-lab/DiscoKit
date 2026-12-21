// Research a thought you've discovered: into a free slot, internalizing over 4 turns.
import { game } from '~/server/game';

export async function POST(request: Request) {
  const { id } = await request.json().catch(() => ({ id: '' }));
  return Response.json(game.researchThought(String(id ?? '')));
}

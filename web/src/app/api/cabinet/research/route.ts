// Internalize a thought you've gained: into a free slot, for 4 turns.
import { game } from '~/server/game';

export async function POST(request: Request) {
  const { id } = await request.json().catch(() => ({ id: '' }));
  return Response.json(game.researchThought(String(id ?? '')));
}

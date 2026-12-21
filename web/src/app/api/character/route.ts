// Your levels as set on the character page; the game rolls with them.
import { game } from '~/server/game';

export async function POST(request: Request) {
  const { levels } = await request.json().catch(() => ({ levels: {} }));
  return Response.json(game.saveCharacter(levels ?? {}));
}

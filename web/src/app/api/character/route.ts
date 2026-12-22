// The character sheet: who you start as ({ begin }), points put into skills ({ learn }), or a
// Thought Cabinet slot ({ slot }).
import { game } from '~/server/game';

export async function POST(request: Request) {
  return Response.json(game.saveCharacter(await request.json().catch(() => ({}))));
}

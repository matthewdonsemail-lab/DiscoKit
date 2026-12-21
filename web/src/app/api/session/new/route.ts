// Close this thread and start again from scratch (it stays in life.db).
import { game } from '~/server/game';

export async function POST() {
  return Response.json(game.newSession());
}

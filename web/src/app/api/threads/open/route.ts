// Go back to one of your threads.
import { game } from '~/server/game';

export async function POST(req: Request) {
  const { id } = await req.json();
  return Response.json(game.openThread(Number(id)));
}

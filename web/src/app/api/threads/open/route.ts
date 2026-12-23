// Go back to one of your threads.
import { game } from '~/server/game';
import { tell } from '~/server/screens';

export async function POST(req: Request) {
  const { id } = await req.json();
  const opened = game.openThread(Number(id));
  tell({ type: 'moved' });
  return Response.json(opened);
}

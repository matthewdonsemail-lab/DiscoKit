// Your threads, newest first; POST starts a new one beside them.
import { game } from '~/server/game';
import { tell } from '~/server/screens';

export async function GET() {
  return Response.json(game.threads());
}

export async function POST() {
  const made = game.newThread();
  tell({ type: 'moved' });
  return Response.json(made);
}

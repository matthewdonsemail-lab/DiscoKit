// Your threads, newest first; POST starts a new one beside them.
import { game } from '~/server/game';

export async function GET() {
  return Response.json(game.threads());
}

export async function POST() {
  return Response.json(game.newThread());
}

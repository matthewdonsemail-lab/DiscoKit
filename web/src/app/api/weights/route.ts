// How much each skill and thought speaks: 1 as it comes, 0 never, up to 3 a lot.
import { game } from '~/server/game';

export async function GET() {
  return Response.json(game.weights());
}

export async function POST(request: Request) {
  return Response.json(game.saveWeights(await request.json().catch(() => ({}))));
}

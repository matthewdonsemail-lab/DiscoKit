// The Thought Cabinet screen: every thought (yours marked, how far along), your attributes,
// health and morale, the bonuses your thoughts give, your experience and skill points.
import { game } from '~/server/game';

export async function GET() {
  return Response.json(game.cabinetView());
}

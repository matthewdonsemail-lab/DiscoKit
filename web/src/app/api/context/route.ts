// How full the context sent to SubQ is: the fixed part, the thread, against compaction and the window.
import { game } from '~/server/game';

export async function GET() {
  return Response.json(game.context());
}

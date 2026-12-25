// The journal: your tasks, white checks and what's established. POST moves a task to a state
// ({ key, state }, or the old { key, done }) and gives the journal back.
import { game } from '~/server/game';

export async function GET() {
  return Response.json(game.journal());
}

export async function POST(request: Request) {
  // state is one of open, claimed, done, failed, expired, dropped; done (true/false) is the
  // old yes/no mark and still means done and open.
  const { key, state, done } = await request.json().catch(() => ({}));
  if (typeof key !== 'string') return Response.json({ error: 'Which task?' }, { status: 400 });
  return Response.json(game.markTask(key, typeof state === 'string' ? state : !!done));
}

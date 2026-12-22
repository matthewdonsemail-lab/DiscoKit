// The journal: your tasks, white checks and what's established. POST marks a task done or
// not ({ key, done }) and gives it back.
import { game } from '~/server/game';

export async function GET() {
  return Response.json(game.journal());
}

export async function POST(request: Request) {
  const { key, done } = await request.json().catch(() => ({}));
  if (typeof key !== 'string') return Response.json({ error: 'Which task?' }, { status: 400 });
  return Response.json(game.markTask(key, !!done));
}

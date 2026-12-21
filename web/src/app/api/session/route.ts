// The current thread and its options; a new one opens with a voice and options ready.
// With ?open=0 it comes back empty, and the page streams the opening through /api/turn.
import { game } from '~/server/game';

export async function GET(request: Request) {
  const open = new URL(request.url).searchParams.get('open') !== '0';
  return Response.json(await game.session({ open }));
}

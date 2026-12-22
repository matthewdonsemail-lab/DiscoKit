// One skill's panel (?id=logic): what it does, where its level comes from, how it's done;
// or with &around=1, what your messages say around its subject.
import { game } from '~/server/game';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = q.get('id') ?? '';
  if (q.has('around')) return Response.json({ around: game.around(id) });
  const info = game.skill(id);
  return info ? Response.json(info) : Response.json({ error: 'No such skill' }, { status: 404 });
}

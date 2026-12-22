// Settings, "Your phone": turns the way in for phones on and off, and gives the link its code
// holds. Only from this computer (server/localOnly.ts).
import { phone } from '~/server/phone';
import { refused } from '~/server/localOnly';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) => refused(request, false) ?? Response.json(phone().status());

export async function POST(request: Request) {
  const no = refused(request, true);
  if (no) return no;
  const { action } = (await request.json().catch(() => ({}))) as { action?: string };
  try {
    if (action === 'start') await phone().start(Number(new URL(request.url).port) || 80);
    else if (action === 'stop') phone().stop();
    else if (action === 'forget') phone().forget();
    else return Response.json({ error: 'Nothing to do' }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
  return Response.json(phone().status());
}

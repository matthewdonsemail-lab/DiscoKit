// DiscoKit reloading itself (server/reload.ts). A page says it's gone quiet: { quiet: <page> }.
// Or something else on this computer that has changed the code asks for a reload, as the
// writer does with its reload tool: { title, changes, voice, line }. Checked first, the same way.
import { createTools } from '../../../../../engine/index.ts';
import { repo } from '~/server/game';
import { refused } from '~/server/localOnly';
import { lineUp, quietOn } from '~/server/reload';

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { quiet?: string; title?: string; changes?: string[]; voice?: string; line?: string };
  if (typeof body.quiet === 'string') {
    quietOn(body.quiet);
    return new Response(null, { status: 204 });
  }
  const no = refused(request, true);
  if (no) return no;
  const said = await createTools(repo)('reload', body);
  lineUp();
  return Response.json({ said }, { status: said.startsWith('Not reloading') ? 409 : 200 });
}

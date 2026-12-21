import { people } from '~/server/people';

export const dynamic = 'force-dynamic';

// The people who can be named, with their pictures (for inline faces in the lines).
export function GET() {
  try {
    return Response.json(people().map(({ key, exact, label, hash }) => ({ key, exact, label, hash })));
  } catch (e) {
    return Response.json([], { headers: { 'x-error': String((e as Error).message).slice(0, 120) } });
  }
}

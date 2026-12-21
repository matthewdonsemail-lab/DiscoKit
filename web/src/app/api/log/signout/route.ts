// Sign out of log: the tokens on this computer are deleted.
import { logStatus, signOut } from '../../../../../../engine/index.ts';
import { repo } from '~/server/game';

export function POST() {
  signOut(repo);
  return Response.json(logStatus(repo));
}

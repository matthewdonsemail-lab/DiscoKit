// How the writer names people: only as log names them (people/whois.ts), never a guess. Pure.
import { PLAYER } from '../config/player.ts';

export const PEOPLE_RULE = `PEOPLE: each person in his messages is named the way log knows them: a name, "Name (@handle)", or just "@handle" when log knows no name for that account. Call people only by those names. A bare @handle is someone whose name you don't know: use the handle, never guess a name. The same handle on two platforms can be two different people (or one of them can be ${PLAYER} himself): never treat two accounts as one person unless they carry the same name here.`;

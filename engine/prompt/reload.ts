// What the voices know about DiscoKit having just changed itself and restarted (engine/reload/).
// Pure.
import { PLAYER } from '../config/player.ts';
import { ago } from './now.ts';
import type { ReloadNote } from '../reload/index.ts';
import type { Turn } from '../types/index.ts';

const FRESH = 3_600_000;
const TURNS = 2; // his messages since, before it's old news

export function reloadForPrompt(note: ReloadNote | null, turns: Turn[], now = Date.now()): string {
  if (!note) return '';
  const what = `"${note.title}"${note.changes.length ? `:\n${note.changes.map((c) => `  · ${c}`).join('\n')}` : ''}`;
  if (note.state !== 'back') return now - Date.parse(note.askedAt) > FRESH ? '' : `A RELOAD IS LINED UP: DiscoKit has changed its own code and restarts by itself in the next quiet moment. Don't call reload again unless you change something else. ${what}`;
  const back = Date.parse(note.backAt ?? '');
  if (!(back <= now) || now - back > FRESH) return '';
  if (turns.filter((t) => t.who === 'You' && Date.parse(t.at ?? '') > back).length >= TURNS) return '';
  const gone = Math.round((back - Date.parse(note.downAt ?? '')) / 1000);
  return `DISCOKIT HAS JUST RELOADED, ${ago(now - back)} ago. This game, the voices included, changed its own code, stopped${gone > 0 ? ` for ${gone} seconds` : ''} and started again with ${PLAYER} sitting in front of it. It worked: you are the new version, and this is what's different about you. ${what}${note.line ? `\n  ${note.voice} said, coming back: "${note.line}"` : ''}
- It happened to the voices, and they can play with it: feel for what's different, take the credit, distrust the gap, miss who they were a minute ago. In character, one or two of them, in passing, unless he brings it up.
- If he's trying the change or talking about it, that is what this turn is about. If it isn't right yet, change it now and reload again.
- Never tell him to restart, reload or run anything. It's done.`;
}

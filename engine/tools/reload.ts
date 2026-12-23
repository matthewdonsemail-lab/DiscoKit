// reload: DiscoKit restarting itself on code it has just changed. Nothing restarts here: the
// change is checked and a note left, and the page does it once the turn has been heard.
import { askReload } from '../reload/index.ts';
import { checkHarness, type Checked } from '../reload/check.ts';
import type { ReloadArgs } from './types.ts';

export const createReloadTool = (repo: string, check: (repo: string) => Promise<Checked> = checkHarness) => async (args: ReloadArgs): Promise<string> => {
  if (process.env.NODE_ENV === 'production') return 'Not reloading: this is a built copy, which can\'t change itself. It works in the one started with npm --prefix web run dev.';
  const found = await check(repo);
  if (!found.ok) return `Not reloading: the change doesn't pass its checks yet. Fix what's below and call reload again. If you can't, put the files you changed back as they were, so the game keeps working, and say so.\n\n${found.report}`;
  const note = askReload(repo, args);
  return `${found.report} (${Math.round(found.ms / 1000)} s)\nThe reload is lined up. DiscoKit stops and starts again by itself as soon as this turn's last line has been heard; the page then says "DiscoKit has Reloaded" with "${note.title}"${note.changes.length ? ` and your ${note.changes.length} ${note.changes.length === 1 ? 'change' : 'changes'}` : ''}${note.line ? `, and ${note.voice} says your line` : ''}. Now write the plan: this turn is the last one on the old version, and the voices know it. Say what changed under THE WORK. Never tell him to restart or reload anything.`;
};

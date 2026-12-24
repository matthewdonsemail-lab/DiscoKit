// Several voices with real tools on one computer. Looking things up runs side by side; anything
// that changes something takes its turn, so two of them are never in the same file at once; and
// a reload waits until nobody else is in the middle of something. Only a voice that was given a
// job this turn changes anything: the others can look as much as they like.
import { onlyReads } from '../tools/index.ts';
import { refusal } from '../tools/bash.ts';
import type { CallTool } from '../types/index.ts';

export interface Workshop {
  run: (who: string, name: string, args: Record<string, unknown>) => Promise<string>;
  // Why this voice can't make this call, or null when it can.
  refuse: (who: string, name: string, args: Record<string, unknown>) => string | null;
  start: (who: string) => void;
  finish: (who: string) => void;
}

// log's own commands and tools that look: by what they're called.
const LOOKS = /(search|read|list|show|chats|messages|dms|posts|people|waiting|status|get|guide|map|overview|view|describe|fetch)$/i;

export function looksOnly(name: string, args: Record<string, unknown>): boolean {
  if (onlyReads(name, args)) return true;
  if (name === 'bash') {
    const cmd = String(args.command ?? '').trim();
    if (!/^log(\.exe)?\s/.test(cmd) || /--live\b|[<>;&|`\n]|\$\(/.test(cmd)) return false; // (safe mode's own commands are in onlyReads)
    return cmd.split(/\s+/).slice(1, 4).filter((w) => /^[a-z]/i.test(w)).slice(0, 2).some((w) => LOOKS.test(w));
  }
  if (name === 'mcp_call') return LOOKS.test(String(args.tool ?? ''));
  return false;
}

// each: what a voice's calls go through, one of its own for each voice (log's guides).
export function createWorkshop(tools: CallTool, hasJob: (who: string) => boolean, each: (call: CallTool) => CallTool = (c) => c): Workshop {
  const own = new Map<string, CallTool>();
  const callFor = (who: string) => own.get(who) ?? own.set(who, each(tools)).get(who)!;
  const working = new Set<string>();
  const reloading = new Set<string>(); // waiting to reload: not in anyone's way
  let turn: Promise<unknown> = Promise.resolve();
  let checks: (() => void)[] = [];
  const moved = () => { const now = checks; checks = []; now.forEach((f) => f()); };
  const alone = async (who: string) => {
    while ([...working].some((w) => w !== who && !reloading.has(w))) await new Promise<void>((ok) => checks.push(ok));
  };
  const inTurn = (fn: () => Promise<string>): Promise<string> => {
    const mine = turn.then(fn, fn);
    turn = mine.catch(() => {});
    return mine;
  };
  return {
    start: (who) => void working.add(who),
    finish: (who) => { working.delete(who); reloading.delete(who); moved(); },
    refuse: (who, name, args) => {
      if (looksOnly(name, args) || hasJob(who)) return null;
      const why = name === 'bash' ? refusal(String(args.command ?? '')) : null;
      return `Not run: you weren't given a job this turn, so you can look at anything but change nothing.${why ? ` This one: ${why.replace(/^Not run: /, '')}` : ''}`;
    },
    run: async (who, name, args) => {
      const call = callFor(who);
      if (looksOnly(name, args)) return call(name, args);
      if (name === 'reload') {
        reloading.add(who);
        moved();
        await alone(who);
      }
      return inTurn(() => call(name, args));
    },
  };
}

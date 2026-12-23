// Messages sent as him, from the thinking pass's tools: one goes out only when its exact words
// were already on his page (THE WORK, in an earlier turn) and what he just said is a yes. Every
// other call runs as it is. Pure but for the call it hands on.
import { sectionOf } from '../../prompt/cast.ts';
import type { CallTool, Turn } from '../../types/index.ts';

const YES = /\b(send|yes|yeah|yep|do it|approved?|ship it|fire away)\b/i;
const NO = /\b(don'?t|do not|not yet|no|stop|wait|hold)\b/i;
// What reaches somebody: log's sends. Its own words for them, live.
const SENDS = /\b(send|dm|reply|repl(?:y|ies)|comment|post|message|quote|queue\s+run|voice)/i;

const flat = (s: string) => s.toLowerCase().replace(/\\n|\s+/g, ' ').replace(/[“”"'‘’\\]/g, '').replace(/\s+/g, ' ').trim();

// The words a call would send, null when it sends nothing; '' when it doesn't show them.
export function sending(name: string, args: Record<string, unknown>): string | null {
  if (name === 'bash') {
    const cmd = String(args.command ?? '');
    if (!/\blog(?:\.exe)?\b/.test(cmd) || !/--live\b/.test(cmd) || !SENDS.test(cmd)) return null;
    // More than one in a command: each has to be looked at, so they go one at a time.
    if ((cmd.match(/--live\b/g) ?? []).length > 1) return '';
    const m = /--text[= ]+(?:"((?:\\[\s\S]|[^"\\])*)"|'([^']*)')/.exec(cmd);
    return m ? (m[1] ?? m[2] ?? '') : '';
  }
  if (name === 'mcp_call' && args.server === 'log') {
    const all = JSON.stringify(args.arguments ?? {});
    if (!/Live$/.test(String(args.tool)) && !/Live"|"live":\s*true|--live/.test(all)) return null;
    if (!SENDS.test(`${args.tool} ${all}`.replace(/([a-z])([A-Z])/g, '$1 $2'))) return null;
    return /"text":\s*"((?:\\.|[^"\\])*)"/.exec(all)?.[1] ?? '';
  }
  return null;
}

export function guardSends(call: CallTool, turns: Turn[], said: string): CallTool {
  // The drafts he's been shown, each whole: a word or two of one isn't it.
  const drafts = new Set(turns.filter((t) => t.who === 'You' && t.plan).flatMap((t) =>
    sectionOf(String(t.plan), 'THE WORK').split(/\n(?=\s*[-*•·]\s)/).flatMap((item) => item.split(/\bDraft:\s*/).slice(1).map((d) => flat(d)))));
  const yes = YES.test(said) && !NO.test(said);
  return async (name, args) => {
    const words = sending(name, (args ?? {}) as Record<string, unknown>);
    if (words == null) return call(name, args);
    if (!words.trim()) return 'Not sent: send one message per command, with its words in --text "…".';
    if (!drafts.has(flat(words))) return 'Not sent: he hasn\'t seen these words yet. Put them under THE WORK as a draft; when he says to send it, send exactly that.';
    if (!yes) return 'Not sent: he has seen this draft but hasn\'t said to send it. Leave it under THE WORK.';
    return call(name, args);
  };
}

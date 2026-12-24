// Messages sent as him. One goes out only when its exact words were already on his page (THE
// WORK, in an earlier turn), what he just said is a yes, and log's voice tool passes them, for
// that person, right then. The one way past the voice tool is him saying to go over the gate.
// Every other call runs as it is.
import { sectionOf } from '../../prompt/cast.ts';
import { draftOf, flat, itemsOf, logVoice, nameOf, type LogVoice } from '../../tools/logWork.ts';
import type { CallTool, Turn } from '../../types/index.ts';

const YES = /\b(send|yes|yeah|yep|do it|approved?|ship it|fire away)\b/i;
const NO = /\b(don'?t|do not|not yet|no|never|stop|wait|hold)\b/i;
const OVER = /\b(over|past|skip|bypass|ignore|without)\b[^.!?\n]{0,30}\bgate\b/i;
// What reaches somebody: log's sends, anything live that carries words (a note with a connection),
// and typing into the open browser, which is a send nobody can read first.
const SENDS = /\b(send|dm|reply|repl(?:y|ies)|comment|post|message|quote|queue\s+run|voice|repl\s+(?:type|press|fillRole))|--(?:text|note|caption|message|body)\b/i;
// log's own switches for going round its checks.
const ROUND = /overGate|skipStyleCheck|LOG_[A-Z_]*GATE/i;

export const overTheGate = (said: string): boolean => OVER.test(said) && !NO.test(said);

// The words a call would send, null when it sends nothing; '' when it doesn't show them.
export function sending(name: string, args: Record<string, unknown>): string | null {
  if (name === 'bash') {
    const cmd = String(args.command ?? '');
    if (!/\blog(?:\.exe)?\b/.test(cmd) || !/--live\b/.test(cmd) || !SENDS.test(cmd)) return null;
    // More than one in a command: each has to be looked at, so they go one at a time.
    if ((cmd.match(/--live\b/g) ?? []).length > 1) return '';
    const m = /--(?:text|note|caption|message|body)[= ]+(?:"((?:\\[\s\S]|[^"\\])*)"|'([^']*)')/.exec(cmd);
    return m ? (m[1]?.replace(/\\(["\\$`])/g, '$1') ?? m[2] ?? '') : '';
  }
  if (name === 'mcp_call' && args.server === 'log') {
    const all = JSON.stringify(args.arguments ?? {});
    if (/^(logSearch|logGet|getGuide|search)$/.test(String(args.tool))) return null; // reads about a send
    if (!/Live$/.test(String(args.tool)) && !/Live\b|"live":\s*true|--live/.test(all)) return null;
    if (!SENDS.test(`${args.tool} ${all}`.replace(/([a-z])([A-Z])/g, '$1 $2'))) return null;
    const m = /"text":\s*("(?:\\.|[^"\\])*")/.exec(all);
    return m ? (JSON.parse(m[1]) as string) : '';
  }
  return null;
}

export function guardSends(call: CallTool, turns: Turn[], hisWords: string | (() => string), voice: Pick<LogVoice, 'ask'> = logVoice): CallTool {
  // The drafts he's been shown, each whole (a word or two of one isn't it), and who each is for.
  const drafts = new Map(turns.filter((t) => t.who === 'You' && t.plan).flatMap((t) =>
    itemsOf(sectionOf(String(t.plan), 'THE WORK')).filter((i) => draftOf(i)).map((i) => [flat(draftOf(i)), i] as const)));
  return async (name, args) => {
    // Everything he's said this turn, up to now: a stop said while they work is a no.
    const said = typeof hisWords === 'string' ? hisWords : hisWords();
    const over = overTheGate(said);
    const yes = (YES.test(said) || over) && !NO.test(said);
    const words = sending(name, (args ?? {}) as Record<string, unknown>);
    if (words == null) return call(name, args);
    if (!words.trim()) return 'Not sent: send one message per command, with its words in --text "…".';
    const item = drafts.get(flat(words));
    if (item == null) return 'Not sent: he hasn\'t seen these words yet. Put them through log_voice, then under THE WORK as a draft; when he says to send it, send exactly that.';
    if (!yes) return 'Not sent: he has seen this draft but hasn\'t said to send it. Leave it under THE WORK.';
    if (over) return call(name, args);
    if (ROUND.test(JSON.stringify(args))) return 'Not sent: only he can say to go over the voice gate, and he hasn\'t. Send it without that switch.';
    const to = nameOf(item);
    if (!to) return 'Not sent: the draft doesn\'t say who it\'s for, so the voice tool can\'t check it. Show it again as - **Name** (where, date): … Draft: "…".';
    const got = await voice.ask({ to, text: words, ...(/\b(comment|post|public|tweet|quote)\b/i.test(item.split(/\bDraft:/)[0]) ? { publicReply: true } : {}) });
    if (!got.passed.length) return `Not sent: it didn't get through log's voice tool, so it stays here unless he says to go over the gate. What it said:\n${got.text}\n\nWrite it again the way he writes, put that through log_voice, and show him the new words.`;
    return call(name, args);
  };
}

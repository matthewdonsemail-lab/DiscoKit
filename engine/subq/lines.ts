// The writing pass's reply, a line at a time: each line goes to the page the moment SubQ has
// finished it, while it's still writing the next. A line shown is never taken back or shown
// twice, even when the reply breaks and is asked for again (plans/engine/subq/stream_lines.md).
// Pure: runs on a computer and in a browser.
import { linesOf, parseReply, type Reply, type ReplyLine } from './parse.ts';
import { StreamCut, type OnText } from './stream.ts';
import type { ChatMessage, SavantResult } from '../types/index.ts';

// Finds each finished {...} in the reply's "lines" as the text grows. Only what reads as
// strict JSON counts: at the first slip it stops, and the rest waits for the whole reply.
export function createLineReader(onLine: (line: ReplyLine) => void): OnText {
  let at = -1; // where it has read to; -1 until the lines begin
  let start = 0, depth = 0, inString = false, over = false;
  return (text) => {
    if (over) return;
    if (at < 0) {
      const open = /"lines"\s*:\s*\[/.exec(text);
      if (!open) return;
      at = open.index + open[0].length;
    }
    for (; at < text.length; at++) {
      const c = text[at];
      if (inString) {
        if (c === '\\') {
          if (at + 1 >= text.length) return; // what it escapes hasn't arrived
          at++;
        } else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === '{' && depth++ === 0) start = at;
      else if (c === '}' && --depth === 0) {
        let line: ReplyLine;
        try {
          line = JSON.parse(text.slice(start, at + 1)) as ReplyLine;
        } catch {
          return void (over = true);
        }
        onLine(line);
      } else if (c === ']' && depth === 0) return void (over = true); // the last line
    }
  };
}

export interface LineRequest {
  messages: ChatMessage[];
  ask: (onText: OnText) => Promise<SavantResult>;
  // Asked once more, with what it sent and what was wrong with it.
  again: (messages: ChatMessage[], onText: OnText, first: SavantResult) => Promise<SavantResult>;
  onLine: (line: ReplyLine) => void;
  onFail?: (out: SavantResult, why: Error) => void;
  // A reply with no lines in it is kept (onFail) and asked for again, unless the voices can
  // open the talk without it.
  linesMust?: boolean;
}

export async function streamLines({ messages, ask, again, onLine, onFail, linesMust = true }: LineRequest): Promise<{ reply: Reply; out: SavantResult }> {
  let said = 0; // lines already on the page
  const attempt = async (send: (onText: OnText) => Promise<SavantResult>): Promise<{ out: SavantResult; reply?: Reply; why?: Error }> => {
    let n = 0;
    const show = (raw: ReplyLine) => {
      for (const line of linesOf(raw)) {
        if (n++ < said) continue; // the first reply already said it
        said++;
        onLine(line);
      }
    };
    let out: SavantResult;
    try {
      out = await send(createLineReader(show));
    } catch (e) {
      if (!(e instanceof StreamCut)) throw e;
      return { out: { text: e.text, usage: {}, finish: 'cut', message: {} }, why: e };
    }
    try {
      const reply = parseReply(out.text);
      for (const line of (reply.lines ?? []).slice(said)) {
        said++;
        onLine(line);
      }
      if (!said) {
        const why = new Error('it had no lines in it');
        if (linesMust) return { out, why };
        onFail?.(out, why);
      }
      return { out, reply };
    } catch (e) {
      return { out, why: e instanceof Error ? e : new Error(String(e)) };
    }
  };

  const first = await attempt(ask);
  if (first.reply) return { reply: first.reply, out: first.out };
  onFail?.(first.out, first.why!);
  const wrong = first.out.finish === 'length' || first.out.finish === 'cut' ? 'it was cut off' : first.why!.message;
  const kept = said ? ` Its first ${said === 1 ? 'line has' : `${said} lines have`} already been said out loud: begin with ${said === 1 ? 'it' : 'them'} again, word for word, then carry on from there.` : '';
  const retry: ChatMessage[] = [
    ...(first.out.convo ?? messages),
    { role: 'assistant', content: first.out.text || '(empty)' },
    { role: 'system', content: `That reply can't be used (${wrong}). "lines" needs what each voice says, as {"skill":"...","text":"..."}. Send the whole reply again as valid JSON only, shorter if it needs to be, with no bare double quotes inside strings.${kept}` },
  ];
  let second: Awaited<ReturnType<typeof attempt>>;
  try {
    second = await attempt((onText) => again(retry, onText, first.out));
  } catch (e) {
    if (!said) throw e;
    second = { out: first.out, why: e instanceof Error ? e : new Error(String(e)) };
  }
  if (second.reply) return { reply: second.reply, out: second.out };
  onFail?.(second.out, second.why!);
  // What was said stands; there are just no options with it.
  if (said) return { reply: { lines: [], options: [], thought: null }, out: second.out };
  throw new Error('Savant\'s reply did not parse twice; your message is saved and back in the box, send it again');
}

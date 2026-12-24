// Working in log the way log says to: its own guide for the job, read before the job is done, and
// its voice tool on every word that goes out as him.
//
//   log_guide   log's step-by-step page for a job (his words, a use case or a topic)
//   log_voice   a draft graded against how he really writes, to that person. Sends nothing
import { execFile } from 'node:child_process';
import { PLAYER } from '../config/player.ts';
import { BASH, TOOL_PATH } from './constants.ts';
import { clip } from './clip.ts';
import type { CallTool } from '../types/index.ts';
import type { LogGuideArgs, LogVoiceArgs, McpCallArgs } from './types.ts';

const GUIDE_CAP = 15_000;

export const flat = (s: string) => s.toLowerCase().replace(/\\n|\s+/g, ' ').replace(/[“”"'‘’\\]/g, '').replace(/\s+/g, ' ').trim();

// --- the voice tool ---------------------------------------------------------------------------

export interface VoiceAnswer { text: string; passed: string[] } // passed: the drafts it let through, whole
type RunVoice = (args: string[]) => Promise<string>;

const runVoice: RunVoice = (args) =>
  new Promise((ok) => {
    // A draft it refuses exits 1 with its reasons, which are the answer.
    execFile(BASH, ['-c', 'log "$@"', 'log', 'voice', ...args], { timeout: 120_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true, env: { ...process.env, PATH: TOOL_PATH } }, (err, stdout, stderr) =>
      ok(stdout.trim() || `The voice tool didn't answer: ${(stderr || err?.message || 'nothing came back').trim().slice(0, 400)}`));
  });

const list = (v: unknown): string[] => (Array.isArray(v) ? v : v == null ? [] : [v]).map((x) => String(x).trim()).filter(Boolean);

// Which of the drafts its answer says passed: one draft, or 3 to 5 ranked.
export function passedIn(answer: string, drafts: string[]): string[] {
  if (drafts.length === 1 && /^log voice: \S+ PASS\b/m.test(answer)) return drafts;
  return [...answer.matchAll(/^\s*\d+\. PASS \S+\s+\(option (\d+)\)/gm)].flatMap((m) => drafts[Number(m[1]) - 1] ?? []);
}

export function createLogVoice(run: RunVoice = runVoice) {
  const passed = new Set<string>();
  let turn: Promise<unknown> = Promise.resolve(); // one at a time: several at once break its index
  async function ask({ to, with: chat, text, options, context, publicReply }: LogVoiceArgs): Promise<VoiceAnswer> {
    const who = String(to ?? '').trim().replace(/^@/, '');
    if (!who) return { text: 'Not run: give "to", who it is for.', passed: [] };
    const drafts = [...list(options), ...list(text)].slice(0, 5);
    const args = ['--to', who, '--with', String(chat ?? '').trim() || who];
    if (drafts.length === 1) args.push('--text', drafts[0]);
    else for (const d of drafts) args.push('--options', d);
    if (context) args.push('--context', String(context));
    if (publicReply) args.push('--publicReply');
    const mine = turn.then(() => run(args));
    turn = mine.catch(() => {});
    const answer = await mine;
    const good = passedIn(answer, drafts);
    for (const d of good) passed.add(flat(d));
    return { text: clip(answer), passed: good };
  }
  return { ask, has: (draft: string) => passed.has(flat(draft)) };
}

// One for the whole process: what passed while he was being shown it is known when he says send.
export const logVoice = createLogVoice();
export type LogVoice = ReturnType<typeof createLogVoice>;

// --- drafts on his page -----------------------------------------------------------------------

const DRAFT = /\bDraft:\s*[“"]?([\s\S]*?)[”"]?\s*$/;
// The finished work, item by item, as he's shown it.
export const itemsOf = (work: string): string[] => work.split(/\n(?=\s*[-*•·]\s)/);
// Who it's for: the name in bold, or (kept without its bold) what stands before its (where, date).
export const nameOf = (item: string): string => (/\*\*(.+?)\*\*/.exec(item)?.[1] ?? /^\s*[-*•·]?\s*([^\n(:]{1,40}?)\s*(?:\([^)\n]*\)\s*)?:/.exec(item.split(/\bDraft:/)[0]!)?.[1] ?? '').replace(/^(reply|message|answer|dm|send)( to)?\s+/i, '').replace(/^@/, '').trim();
export const draftOf = (item: string): string => DRAFT.exec(item)?.[1]?.trim() ?? '';

// Every draft in it has been through the voice tool. One that hasn't goes through now, and one it
// won't pass isn't shown as something he could send.
export async function voicedWork(work: string, voice: Pick<LogVoice, 'ask' | 'has'> = logVoice, budget = 90_000): Promise<string> {
  const until = Date.now() + budget;
  const out: string[] = [];
  for (const item of itemsOf(work)) {
    const draft = draftOf(item);
    if (!draft || voice.has(draft)) { out.push(item); continue; }
    const name = nameOf(item);
    const pub = /\b(comment|post|public|tweet|quote)\b/i.test(item.slice(0, item.search(DRAFT)));
    let why = '';
    if (!name) why = "it doesn't say who it's for";
    else if (Date.now() > until) why = "there wasn't time to check it";
    else {
      const got = await voice.ask({ to: name, text: draft, ...(pub ? { publicReply: true } : {}) }).catch((e: Error) => ({ text: `The voice tool didn't answer: ${e.message}`, passed: [] }));
      if (got.passed.length) { out.push(item); continue; }
      why = /^log voice: .*(\bFAIL\b|none passes)/m.test(got.text) ? "the voice tool says it doesn't sound like you" : "the voice tool couldn't check it";
    }
    out.push(item.replace(DRAFT, `No reply ready yet: ${why}.`));
  }
  return out.join('\n');
}

// --- the guides -------------------------------------------------------------------------------

type McpCall = (args: McpCallArgs, cap?: number) => Promise<string>;

export const createLogGuide = (call: McpCall) => async ({ ask, useCase, topic }: LogGuideArgs): Promise<string> => {
  const args = useCase ? { useCase } : topic ? { topic } : ask ? { ask } : null;
  if (!args) return 'Not run: give ask (his words), useCase or topic.';
  // Its diagram says the steps table again, for a page.
  return (await call({ server: 'log', tool: 'getGuide', arguments: args }, 60_000)).replace(/<!-- stepsDiagram[\s\S]*?<!-- \/stepsDiagram -->\s*/g, '').slice(0, GUIDE_CAP);
};

const PAGES: [RegExp, string][] = [
  [/^(twitter|x)/i, 'twitter/dmInbox'],
  [/^telegram/i, 'telegram/dmReply'],
  [/^discord/i, 'discord/channelReply'],
  [/^instagram/i, 'instagram/dmReply'],
  [/^gmail/i, 'gmail/emailReply'],
  [/^slack/i, 'slack/dmReply'],
  [/^linkedin/i, 'linkedin/network'],
];
const pageOf = (word: string): string | null => PAGES.find(([re]) => re.test(word))?.[1] ?? null;

// The guide a call is work under, or null when it needs none.
export function guideFor(name: string, args: Record<string, unknown>): string | null {
  if (name === 'messages_waiting' || name === 'messages_with') return pageOf(String(args.platform ?? '').replace(/^t(ele)?g.*/i, 'telegram') || 'twitter');
  if (name === 'bash') return pageOf(/(?:^|[;&|]\s*)log(?:\.exe)?\s+(\w+)/.exec(String(args.command ?? ''))?.[1] ?? '');
  if (name === 'mcp_call' && args.server === 'log') {
    const tool = String(args.tool ?? '');
    return pageOf(tool === 'logCall' ? JSON.stringify(args.arguments ?? {}).replace(/^.*?"(?:command|tool|name)":\s*"/, '') : tool);
  }
  return null;
}

// Whoever does the work gets the guide with their first look at that platform, once: it isn't left
// to them to remember it. One per voice, since each only knows what it was given itself.
export function withGuides(call: CallTool): CallTool {
  const read = new Set<string>();
  return async (name, args) => {
    if (name === 'log_guide' && args?.useCase) read.add(String(args.useCase));
    const page = guideFor(name, args ?? {});
    if (!page || read.has(page)) return call(name, args);
    read.add(page);
    const [guide, answer] = await Promise.all([call('log_guide', { useCase: page }), call(name, args)]);
    return `LOG'S GUIDE FOR THIS WORK (${page}). It is ${PLAYER}'s own way of doing it: follow its steps.\n${guide}\n\nWHAT YOUR CALL FOUND:\n${answer}`;
  };
}

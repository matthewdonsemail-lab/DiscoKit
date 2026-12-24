// His open messages on Telegram and X, read through his log CLI with the commands it really
// has (its --help is over 100,000 characters, far past what one answer can hold, so finding
// them there failed). Both only read: log sends nothing and marks nothing read for either.
//
//   messages_waiting   who has written and has no answer yet, newest first, both platforms in one list
//   messages_with      one person's or chat's latest messages, oldest first
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { BASH, TOOL_PATH } from './constants.ts';
import { clip } from './clip.ts';
import { PLAYER } from '../config/player.ts';
import type { MessagesWaitingArgs, MessagesWithArgs } from './types.ts';

export type Platform = 'telegram' | 'twitter';
const NAMES: Record<Platform, string> = { telegram: 'Telegram', twitter: 'X' };
const TIMEOUT = 75_000;

// One row of the list, whichever platform it came from.
export interface Waiting {
  platform: Platform;
  who: string; // the name to ask messages_with for
  at: string;
  last: string;
  unread: number; // how many are unopened; X only says whether any are
  group: boolean;
}

interface TelegramChat { id: string; kind: string; title: string; unread?: number; lastAt?: string; last?: string }
interface XThread { type: string; with: { handle: string }[]; lastAt: string; lastFromMe?: boolean; lastText?: string; unread?: boolean }

// Telegram's own service chat (its login codes stay out), and "X joined Telegram" notices.
const isNotice = (c: TelegramChat) => c.id === 'user:777000' || /^telegram$/i.test(c.title) || /^\[messageAction/.test(c.last ?? '');

export const fromTelegram = (chats: TelegramChat[]): Waiting[] =>
  chats
    .filter((c) => (c.unread ?? 0) > 0 && c.kind !== 'bot' && c.kind !== 'channel' && !isNotice(c))
    .map((c) => ({ platform: 'telegram', who: c.title, at: c.lastAt ?? '', last: c.last ?? '', unread: c.unread ?? 0, group: c.kind !== 'user' }));

export const fromX = (threads: XThread[]): Waiting[] =>
  threads
    .filter((t) => !t.lastFromMe)
    .map((t) => ({ platform: 'twitter', who: t.with.map((w) => w.handle).filter(Boolean).slice(0, 3).join(', '), at: t.lastAt, last: t.lastText ?? '', unread: t.unread ? 1 : 0, group: t.type !== 'oneToOne' }));

const newest = (a: Waiting, b: Waiting) => b.at.localeCompare(a.at);
const oneLine = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };

// The list as the writer reads it: people first, the unopened ones ahead of the opened ones
// still owed an answer; group chats after them, briefly, since nobody there waits on him alone.
export function listed(rows: Waiting[], limit: number): string {
  const row = (r: Waiting) => `- ${r.who} (${NAMES[r.platform]}, ${r.at.slice(0, 16).replace('T', ' ')} UTC${r.platform === 'telegram' ? `, ${r.unread} unopened` : r.unread ? ', unopened' : ''}): ${oneLine(r.last, 220)}`;
  const people = rows.filter((r) => !r.group).sort(newest);
  const unopened = people.filter((r) => r.unread);
  const owed = people.filter((r) => !r.unread);
  const groups = rows.filter((r) => r.group).sort(newest);
  return [
    `UNOPENED, newest first (${unopened.length} people). On Telegram the line shown is the chat's last, which can be his own: read the chat with messages_with before saying what they want:\n${unopened.slice(0, limit).map(row).join('\n') || '(none)'}`,
    owed.length ? `OPENED, BUT THEY WROTE LAST (${owed.length} people):\n${owed.slice(0, limit).map(row).join('\n')}` : '',
    groups.length ? `GROUP CHATS with unread messages (${groups.length}): ${groups.slice(0, 8).map((g) => `${oneLine(g.who, 50)} (${NAMES[g.platform]})`).join('; ')}` : '',
  ].filter(Boolean).join('\n\n');
}

// Run log with its arguments kept apart from the shell, and give back its JSON.
type RunLog = (args: string[]) => Promise<Record<string, unknown>>;
const runLog: RunLog = (args) =>
  new Promise((ok, no) => {
    execFile(BASH, ['-c', 'log "$@"', 'log', ...args, '--json'], { timeout: TIMEOUT, maxBuffer: 32 * 1024 * 1024, windowsHide: true, env: { ...process.env, PATH: TOOL_PATH } }, (err, stdout, stderr) => {
      const at = stdout.search(/^\{/m);
      try {
        const j = JSON.parse(stdout.slice(Math.max(0, at))) as Record<string, unknown>;
        if (j.ok === false) no(new Error(String(j.detail ?? j.code ?? 'log said no')));
        else ok(j);
      } catch {
        no(new Error(oneLine(stderr || err?.message || 'log answered nothing', 300)));
      }
    });
  });

// His account on each platform, as log keeps them (names only; the file holds more).
function accountsNow(): Partial<Record<Platform, string>> {
  const j = JSON.parse(readFileSync(resolve(homedir(), '.logCli/localAccounts.json'), 'utf8')) as { socialAccounts?: { platform: string; accountName: string }[] };
  const of = (p: Platform) => j.socialAccounts?.find((a) => a.platform.toLowerCase() === p)?.accountName;
  return { telegram: of('telegram'), twitter: of('twitter') };
}

const platformOf = (v: unknown): Platform | null => (/^t(ele)?g/i.test(String(v ?? '')) ? 'telegram' : /^(x|tw)/i.test(String(v ?? '')) ? 'twitter' : null);
const whole = (v: unknown, or: number, max: number) => Math.min(max, Math.max(1, Math.floor(Number(v)) || or));

// Who had the last word, and on what: a one-word answer or an emoji says nothing without it.
export function whereItStands(all: { mine: boolean; who: string; text: string }[]): string {
  const last = all.at(-1);
  if (!last) return '';
  const start = all.findLastIndex((m) => m.mine !== last.mine) + 1;
  const before = all.slice(all.slice(0, start).findLastIndex((m) => m.mine === last.mine) + 1, start);
  const say = (ms: typeof all) => ms.slice(-4).map((m) => `"${oneLine(m.text, 200)}"`).join(' ');
  return `\n\nWHERE IT STANDS: ${last.who} wrote last: ${say(all.slice(start))}${before.length ? `, answering ${before.at(-1)!.who}, who had written: ${say(before)}` : ''}.`;
}

export function createMessageTools(run: RunLog = runLog, accounts: () => Partial<Record<Platform, string>> = accountsNow) {
  return {
    async waiting({ platform, limit }: MessagesWaitingArgs = {}): Promise<string> {
      const only = platformOf(platform);
      const mine = accounts();
      const asked = (['telegram', 'twitter'] as const).filter((p) => !only || p === only);
      const said: string[] = [];
      const rows = await Promise.all(asked.map(async (p) => {
        const account = mine[p];
        if (!account) { said.push(`${NAMES[p]}: no account in log.`); return []; }
        try {
          const j = await run(p === 'telegram' ? ['telegram', 'chats', '--account', account, '--limit', '100'] : ['twitter', 'dms', '--account', account, '--waiting', '--limit', '40']);
          said.push(`${NAMES[p]} (${account}): signed in, read just now.`);
          return p === 'telegram' ? fromTelegram((j.chats ?? []) as TelegramChat[]) : fromX((j.threads ?? []) as XThread[]);
        } catch (e) {
          said.push(`${NAMES[p]} (${account}): could not be read just now: ${(e as Error).message}`);
          return [];
        }
      }));
      return clip(`${said.join('\n')}\n\n${listed(rows.flat(), whole(limit, 15, 40))}`);
    },
    async with({ platform, who, limit }: MessagesWithArgs = {}): Promise<string> {
      const p = platformOf(platform);
      const name = String(who ?? '').trim().replace(/^@/, '');
      if (!p || !name) return 'Not run: give platform (telegram or x) and who (the name from messages_waiting).';
      const account = accounts()[p];
      if (!account) return `${NAMES[p]}: no account in log.`;
      const n = whole(limit, 12, 60);
      const j = await run(p === 'telegram' ? ['telegram', 'read', '--account', account, '--chat', name, '--limit', String(n)] : ['twitter', 'dms', '--account', account, '--with', name]);
      const all = (j.messages ?? []) as { at?: string; time?: string; from?: string; senderId?: string; fromMe?: boolean; text?: string }[];
      const from = (m: (typeof all)[number]) => (m.fromMe ? PLAYER.toUpperCase() : (m.from ?? m.senderId ?? name));
      const said = (m: (typeof all)[number]) => (/^\((could not open|encrypted X Chat message)/.test(m.text ?? '') ? "(this one can't be opened)" : oneLine(m.text || '(no text)', 700));
      const shown = all.slice(-n);
      const lines = shown.map((m) => `${(m.at ?? m.time ?? '').slice(0, 16).replace('T', ' ')} ${from(m)}: ${said(m)}`);
      return clip(`${name} on ${NAMES[p]}, oldest first. ${PLAYER.toUpperCase()} is the player: those lines are what he wrote himself, about himself. Every other line is what somebody wrote to him.\n${lines.join('\n') || '(no messages)'}${whereItStands(shown.map((m) => ({ mine: !!m.fromMe, who: from(m), text: said(m) })))}`);
    },
  };
}

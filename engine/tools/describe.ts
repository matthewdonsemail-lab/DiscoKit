// What a call is doing, in plain words for the page: the writer's own "about" if it gave
// one, else worked out from the call. what is the raw command, kept for the fold.
import type { CallArgs, CallDescription } from './types.ts';

const quote = (t: unknown): string => `“${String(t).replace(/^["']|["']$/g, '').slice(0, 60)}”`;
const base = (p: unknown): string => String(p ?? '').replace(/["']/g, '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || String(p ?? '');
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

// A bash command read back as what it does: the first two things, e.g. "counting rows in
// log.db, then reading the history of DiscoKit".
export function plainBash(cmd: string): string {
  const dirs = [...cmd.matchAll(/\bcd\s+("[^"]+"|'[^']+'|\S+)/g)].map((m) => base(m[1]));
  const where = dirs.at(-1);
  const parts = cmd.split(/\|\||&&|;|\|/).map((x) => x.trim()).filter((x) => x && !/^(cd|echo|head|tail|sort|uniq|wc|cut|tr|true)\b/.test(x));
  const say: string[] = [];
  for (const p of parts) {
    let m: RegExpExecArray | null;
    if ((m = /^log(?:\.exe)?\s+search\s+("[^"]*"|'[^']*'|\S+)/.exec(p))) say.push(`searching your messages for ${quote(m[1])}`);
    else if ((m = /^sqlite3\s+(?:-\S+\s+)*("[^"]+"|'[^']+'|\S+)\s*(.*)$/.exec(p))) {
      const db = base(m[1]);
      const sql = m[2].replace(/^["']|["']$/g, '').trim();
      let t: RegExpExecArray | null;
      if (/^\.tables/i.test(sql)) say.push(`listing the tables in ${db}`);
      else if (/^\.schema/i.test(sql)) say.push(`reading how ${db} is laid out`);
      else if ((t = /count\s*\(\s*(?:\*|distinct[^)]*|\w+)\s*\)[\s\S]*?\bfrom\s+(\w+)/i.exec(sql))) say.push(`counting ${t[1]} in ${db}`);
      else if ((t = /\bfrom\s+(\w+)/i.exec(sql))) say.push(`reading ${t[1]} from ${db}`);
      else say.push(`querying ${db}`);
    } else if ((m = /^gh\s+(repo|issue|pr|release|run)\s+(view|list|diff|checks)\s*(\S*)/.exec(p))) say.push(m[1] === 'repo' && m[2] === 'view' ? `checking ${base(m[3] || 'the repo')} on GitHub` : `listing ${m[1]}s on GitHub`);
    else if (/^gh\s+(api|search)\b/.test(p)) say.push('asking GitHub');
    else if ((m = /^git\s+(?:-C\s+(\S+)\s+)?(\w[\w-]*)/.exec(p))) say.push(`${m[2] === 'log' || m[2] === 'shortlog' ? 'reading the history of' : m[2] === 'diff' || m[2] === 'show' ? 'reading the changes in' : 'checking'} ${base(m[1] || where || 'the repo')}`);
    else if ((m = /^find\b.*?-i?name\s+("[^"]+"|'[^']+'|\S+)/.exec(p))) say.push(`looking for ${base(m[1]).replace(/^\*\.?/, '.')} files${where ? ` in ${where}` : ''}`);
    else if ((m = /^(?:rg|grep)\b(?:\s+-\S+)*\s+("[^"]+"|'[^']+'|\S+)/.exec(p))) say.push(`searching${where ? ` ${where}` : ''} for ${quote(m[1])}`);
    else if ((m = /^(?:cat|less|sed|awk)\b.*?(\S+\.\w+)\s*$/.exec(p))) say.push(`reading ${base(m[1])}`);
    else if ((m = /^ls\b(?:\s+-\S+)*\s*(\S*)/.exec(p))) say.push(`looking in ${base(m[1] || where || 'your REPOS')}`);
    else if (/^which\b/.test(p)) say.push('checking what\u2019s installed');
  }
  const uniq = [...new Set(say)];
  return uniq.length ? uniq.slice(0, 2).join(', then ') : `looking through ${where ?? 'your files'}`;
}

export function describeCall(name: string, args: CallArgs = {}): CallDescription {
  const raw = /^mcp_/.test(name) ? `${args.server ?? ''}${args.tool ? `.${args.tool}` : ''}${args.filter ? ` "${args.filter}"` : ''}${args.arguments ? ` ${JSON.stringify(args.arguments)}` : ''}` : name === 'bash' ? String(args.command ?? '') : name === 'web_search' || name === 'treg_search' ? String(args.query ?? '') : name === 'web_read' ? String(args.url ?? '') : /^treg_/.test(name) ? `${args.id ?? ''}${args.query ? ` ${JSON.stringify(args.query)}` : ''}${args.body ? ` ${JSON.stringify(args.body)}` : ''}` : name === 'reload' ? String(args.title ?? '') : /^messages_/.test(name) ? [args.who, args.platform ?? 'telegram and x'].filter(Boolean).join(', ') : name === 'log_guide' ? String(args.useCase ?? args.topic ?? args.ask ?? '') : name === 'log_voice' ? [args.to, args.text ?? (Array.isArray(args.options) ? args.options.join(' / ') : '')].filter(Boolean).join(': ') : String(args.path ?? '');
  let doing: string;
  if (args.about && String(args.about).trim()) doing = String(args.about).trim().replace(/\.$/, '');
  else if (name === 'bash') doing = plainBash(raw);
  else if (name === 'treg_search') doing = `looking through treg for ${quote(args.query ?? '')}`;
  else if (name === 'treg_get') doing = `reading treg's ${args.id ?? 'endpoint'}`;
  else if (name === 'treg_call') doing = `calling ${args.id ?? 'treg'}`;
  else if (name === 'mcp_list') doing = args.server ? `looking at what ${args.server} can do${args.filter ? ` (${args.filter})` : ''}` : 'looking at your MCP tools';
  else if (name === 'mcp_describe') doing = `reading ${args.server}'s ${args.tool}`;
  else if (name === 'mcp_call') doing = `using ${args.server}'s ${args.tool}`;
  else if (name === 'log_guide') doing = 'reading log\'s guide for this';
  else if (name === 'log_voice') doing = args.text || args.options ? `putting it through your voice tool${args.to ? `, for ${args.to}` : ''}` : `reading how you write to ${args.to ?? 'them'}`;
  else if (name === 'messages_waiting') doing = 'reading who is waiting on you';
  else if (name === 'messages_with') doing = `reading your messages with ${args.who ?? 'them'}`;
  else if (name === 'web_search') doing = `searching the web for ${quote(raw)}`;
  else if (name === 'web_read') doing = `reading ${(() => { try { return new URL(raw).hostname.replace(/^www\./, ''); } catch { return 'a page'; } })()}`;
  else if (name === 'read') doing = `reading ${base(raw)}`;
  else if (name === 'reload') doing = 'checking the change holds up, before reloading';
  else doing = /data[\\/]agent[\\/]/.test(raw) ? 'making a note to remember' : `changing ${base(raw)}`;
  return { what: raw, doing: cap(doing) };
}

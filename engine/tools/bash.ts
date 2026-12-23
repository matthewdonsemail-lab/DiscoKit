// bash: a command run in Git Bash from ~/.buzz/REPOS, 90 s at most. Open mode runs it as it
// is, as pi's bash does; safe mode first checks it, read-only commands only, chained or
// piped, no redirects, and only "log search" of the log CLI.
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALLOWED, BASH, CAP, GH_READ, GIT_READ, TOOL_PATH } from './constants.ts';
import { clip } from './clip.ts';
import type { BashArgs, ToolScope } from './types.ts';

// The command with quoted text blanked out ("" and ''), plus what was inside each double
// quote (where bash still expands $( ) and backticks). null if a quote is left open.
export function unquote(cmd: string): { out: string; doubled: string[] } | null {
  let out = '';
  const doubled: string[] = [];
  for (let i = 0; i < cmd.length; ) {
    const ch = cmd[i];
    if (ch === '\\') { out += '  '; i += 2; continue; }
    if (ch === "'") {
      const j = cmd.indexOf("'", i + 1);
      if (j < 0) return null;
      out += "''";
      i = j + 1;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      while (j < cmd.length && cmd[j] !== '"') j += cmd[j] === '\\' ? 2 : 1;
      if (j >= cmd.length) return null;
      doubled.push(cmd.slice(i + 1, j));
      out += '""';
      i = j + 1;
      continue;
    }
    out += ch;
    i++;
  }
  return { out, doubled };
}

// Why safe mode won't run a command, or null when it may.
export function refusal(cmd: string): string | null {
  // Look at the command with its quoted parts set aside: operators, brackets and
  // redirects only count outside quotes (SQL in quotes may hold ; ( ) < >), but $( ) and
  // backticks inside double quotes would still run, so those are refused anywhere.
  const masked = unquote(cmd);
  if (!masked) return 'Not run: a quote is left open. Close every " and \' and try again.';
  const { out, doubled } = masked;
  if (doubled.some((d) => /`|\$\(/.test(d)) || /`|\$\(/.test(out)) return 'Not run: $( ) and backticks aren\'t allowed. Put the value in directly.';
  const bare = out.replace(/2>\s*\/dev\/null|2>&1/g, ' ');
  if (/[<>\n\r]/.test(bare)) return 'Not run: redirects (> <) and line breaks aren\'t allowed outside quotes. Put it on one line, chain with ; or &&, pipe with |, and use sqlite3 -readonly for databases (no python).';
  if (/(^|[^&])&([^&]|$)/.test(bare)) return 'Not run: & (background) isn\'t allowed. Use && to chain instead.';
  if (/(^|\s)(-exec|-execdir|-delete|-ok|-okdir|-fprint\S*|--pre(-glob)?|-i\b|--in-place)(\s|=|$)/.test(bare)) return 'Not run: -exec, -delete, --pre and in-place edits change or run things.';
  // Keys and secrets never leave the machine: whatever is read goes to SubQ and on screen.
  if (/\.env\b|secret|keystore|credential|token|password|passwd|\.pem\b|id_rsa|id_ed25519|\.npmrc|\.netrc|\.ssh\b|auth\.json|cookies?\b/i.test(cmd)) return 'Not run: keys, secrets, tokens, credentials and .env files stay private. Leave those tables and files out.';
  if (/\bsqlite3\b/.test(cmd) && /(^|["'\s;])\.(shell|system|output|once|save|backup|restore|import|load|clone|excel|open|cd|log|trace)\b/i.test(cmd)) return 'Not run: sqlite3 dot-commands that run things or write files.';
  if (/\bawk\b/.test(cmd) && /system\s*\(|print\s*>|\|\s*"/.test(cmd)) return 'Not run: awk that runs or writes things.';
  // ( … ) and { …; } only group commands: each command inside is still checked.
  for (const part of bare.replace(/[(){}]/g, ' ').split(/\|\||&&|;|\|/).map((x) => x.trim()).filter(Boolean)) {
    const w = part.split(/\s+/);
    if (!ALLOWED.has(w[0])) return `Not run: ${w[0]} isn't one of the read-only commands. Use one of: ${[...ALLOWED].join(', ')}. For a database: sqlite3 -readonly <file> "<sql>".`;
    if (/^log(\.exe)?$/.test(w[0]) && w[1] !== 'search') return 'Not run: only "log search" of the log CLI (the rest can send messages).';
    if (w[0] === 'git') while (w[1] === '-C' || w[1] === '--no-pager' || w[1] === '-P') w.splice(1, w[1] === '-C' ? 2 : 1); // git -C <dir> <subcommand>
    if (w[0] === 'git' && !GIT_READ.has(w[1])) return `Not run: git ${w[1] ?? ''}. Read-only: ${[...GIT_READ].join(', ')}.`;
    if (w[0] === 'git' && w[1] === 'branch' && w.slice(2).some((a) => /^-[dDmMcC]|--delete|--move|--copy/.test(a))) return 'Not run: changing branches.';
    if (w[0] === 'git' && (w[1] === 'remote' || w[1] === 'tag') && w.length > 2 && !w.slice(2).every((a) => a.startsWith('-v') || a === '-l' || a === '--list')) return 'Not run: changing remotes or tags.';
    if (w[0] === 'gh') {
      const subs = GH_READ[w[1]];
      if (!(w[1] in GH_READ) || (subs && !subs.includes(w[2]))) return `Not run: gh ${w[1] ?? ''} ${w[2] ?? ''}. Read-only gh only (repo/issue/pr view or list, api GET, search).`;
      if (w[1] === 'api' && w.slice(2).some((a) => /^(-X|--method|-f|-F|--field|--raw-field|--input)$/.test(a))) return 'Not run: gh api only reads (GET).';
    }
    if (w[0] === 'sqlite3' && !w.includes('-readonly')) return 'Not run: add -readonly, as in sqlite3 -readonly <file> "<sql>". Then try again.';
    if (w[0] === 'sed' && w.slice(1).some((a) => /^-[a-zA-Z]*i/.test(a))) return 'Not run: sed -i edits files.';
    if (w[0] === 'xargs' && !ALLOWED.has(w.find((a, k) => k > 0 && !a.startsWith('-')) ?? '')) return 'Not run: xargs only into the read-only commands.';
  }
  return null;
}

// Columns lined up with long runs of spaces are drawn in (log's --help is mostly padding), and
// an answer too long to send back is kept whole in a file it can search, so the part that was
// cut is never mistaken for something that isn't there.
let kept = 0;
export function fitted(raw: string): string {
  const out = raw.replace(/(\S) {8,}/g, '$1  ');
  if (out.length <= CAP) return out;
  try {
    const file = join(tmpdir(), `discokit-output-${kept++ % 6}.txt`).replace(/\\/g, '/');
    writeFileSync(file, out);
    return `${clip(out)}\nTHIS WAS CUT: only the first ${CAP.toLocaleString()} of ${out.length.toLocaleString()} characters are above, so something missing here may well be in the rest. All of it is in ${file}: grep that before saying anything isn't there.`;
  } catch {
    return clip(out);
  }
}

// Run it: stdout, then stderr marked, cut to size. Never rejects.
export const runBash = (cmd: string, cwd: string): Promise<string> =>
  new Promise((ok) => {
    execFile(BASH, ['-c', cmd], { cwd, timeout: 90_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, env: { ...process.env, PATH: TOOL_PATH } }, (err, stdout, stderr) => {
      const out = `${stdout ?? ''}${stderr ? `\n[stderr] ${stderr}` : ''}`.trim();
      ok(fitted(err && !out ? `Failed: ${err.message}` : out || '(no output)'));
    });
  });

export function createBashTool({ repos, open }: ToolScope) {
  return function bash({ command }: BashArgs): string | Promise<string> {
    const cmd = String(command ?? '').trim();
    if (open()) return runBash(cmd, repos); // pi's bash: anything, as it is
    return refusal(cmd) ?? runBash(cmd, repos);
  };
}

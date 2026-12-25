// The fixed settings of the writer's tools: which bash runs, which commands and read-only
// subcommands the safe mode lets through, how much of an answer goes back, where the
// commands are found and which treg CLI is called.
import { resolve } from 'node:path';
import { homedir } from 'node:os';

export const BASH = process.env.LIFE_BASH ?? 'C:/Program Files/Git/bin/bash.exe';
export const ALLOWED = new Set(['log', 'log.exe', 'rg', 'grep', 'cat', 'head', 'tail', 'ls', 'wc', 'find', 'date', 'sort', 'uniq', 'cut', 'cd', 'pwd', 'echo', 'stat', 'file', 'du', 'tree', 'jq', 'sqlite3', 'git', 'gh', 'basename', 'dirname', 'realpath', 'sed', 'awk', 'tr', 'xargs', 'which', 'true']);
// Read-only subcommands of the tools that can also change things.
export const GIT_READ = new Set(['log', 'status', 'show', 'diff', 'ls-files', 'branch', 'grep', 'blame', 'rev-parse', 'remote', 'describe', 'shortlog', 'tag']);
// gh: the subcommands allowed under each command (null: any).
export const GH_READ: Record<string, string[] | null> = { repo: ['view', 'list'], issue: ['view', 'list'], pr: ['view', 'list', 'diff', 'checks'], api: null, search: null, release: ['view', 'list'], run: ['view', 'list'] };
export const CAP = 16_000; // characters of any one result sent back (at 6,000 most searches came back cut, and were asked again)
export const SHOWN = 12_000; // characters of a result the page gets to show
export const MCP_CAP = 8000; // characters of any one MCP answer sent back
// The commands bash may run, found wherever they live on this machine (sqlite3 is in msys64).
const SEP = process.platform === 'win32' ? ';' : ':';
export const TOOL_PATH = [resolve(homedir(), '.bun/bin'), 'C:/msys64/mingw64/bin', 'C:/msys64/usr/bin', 'C:/Program Files/Git/usr/bin', 'C:/Program Files/GitHub CLI', resolve(homedir(), '.local/bin'), process.env.PATH].filter(Boolean).join(SEP);
export const TREG = process.env.TREG_CLI ?? 'treg';

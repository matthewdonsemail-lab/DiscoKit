// The writer's tools, the four pi comes with (read, write, edit, bash), so Savant can look
// things up while it writes a turn, and keep its own notes between turns. What each call
// finds goes back to it as context before it writes the lines, and is shown in the turn.
//
// Scoped, because what it reads includes your messages, written by other people too:
//   read   files in ~/.buzz (all his REPOS), ~/.logCli and this repo (text only, a slice at a time)
//   write  only inside data/agent/, its own workspace (notes it keeps between turns)
//   edit   the same: replace one exact piece of text in a file there
//   bash   read-only commands only, chained or piped, no redirects, 90 s each, starting in
//          ~/.buzz/REPOS: looking (ls, cat, grep, find, …), sqlite3 -readonly, git and gh
//          read-only subcommands, and only "log search" of the log CLI
// and two more, the live web through treg: web_search (crawl4ai.web.search, $0.00089 a
// search) and web_read (crawl4ai.web.scrape, a page as text, $0.00038 a page).
//
// and his open messages on Telegram and X (messages.ts): messages_waiting, messages_with.
//
// and log's own guides and its voice tool (logWork.ts): log_guide, log_voice.
//
// and reload (reload.ts): DiscoKit restarting itself on code it has just changed.
//
// The pieces: definitions.ts (what SubQ is offered), scope.ts (where they reach), files.ts,
// bash.ts, treg.ts and mcp.ts (the tools themselves), describe.ts (a call in plain words).
import { createScope } from './scope.ts';
import { createFileTools } from './files.ts';
import { createBashTool, refusal } from './bash.ts';
import { web_search, web_read, treg_search, treg_get, treg_call } from './treg.ts';
import { createMcp } from './mcp.ts';
import { createMessageTools } from './messages.ts';
import { createLogGuide, logVoice } from './logWork.ts';
import { createReloadTool } from './reload.ts';
import type { LifeTools, ToolResult, ToolRunners } from './types.ts';

export type * from './types.ts';
export { TOOLS } from './definitions.ts';
export { describeCall } from './describe.ts';
export { mcpServers, createMcp } from './mcp.ts';

// Whether a call only reads, so it can run beside others.
const READS = new Set(['read', 'web_search', 'web_read', 'treg_search', 'treg_get', 'mcp_list', 'mcp_describe', 'messages_waiting', 'messages_with', 'log_guide', 'log_voice']);
export const onlyReads = (name: string, args: Record<string, unknown>): boolean =>
  READS.has(name) || (name === 'bash' && refusal(String(args.command ?? '')) === null);

export function createTools(repo: string): LifeTools {
  const scope = createScope(repo);
  const files = createFileTools(scope);

  // The player's MCP servers (mcp.ts): started and connected on first use.
  const mcp = createMcp(repo);

  const messages = createMessageTools();

  const run: ToolRunners = {
    read: files.read,
    write: files.write,
    edit: files.edit,
    bash: createBashTool(scope),
    web_search,
    web_read,
    treg_search,
    treg_get,
    treg_call,
    mcp_list: (args) => mcp.list(args),
    mcp_describe: (args) => mcp.describe(args),
    mcp_call: (args) => mcp.call(args),
    messages_waiting: messages.waiting,
    messages_with: messages.with,
    log_guide: createLogGuide((args, cap) => mcp.call(args, cap)),
    log_voice: async (args) => (await logVoice.ask(args)).text,
    reload: createReloadTool(repo),
  };

  // Run one tool call; always answers with text, never throws.
  return async function call(name, args) {
    try {
      // Looked up as the plain object it is (the arguments are the model's JSON, unchecked).
      const runner = (run as Record<string, ((args: never) => ToolResult) | undefined>)[name];
      if (!runner) return `No such tool: ${name}`;
      return String(await runner((args ?? {}) as never));
    } catch (e) {
      return `Failed: ${(e as Error).message}`;
    }
  };
}

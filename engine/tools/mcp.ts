// The player's MCP servers, the ones connected to Claude (~/.claude.json), opened to the writer:
// the game starts and connects to them itself, as Claude does, and the writer gets three
// tools to reach every tool they have: mcp_list (what a server offers), mcp_describe (one
// tool's inputs) and mcp_call (call it). A server with hundreds of tools (log) costs
// nothing until it's used, since only these three are on offer each turn.
//
// Which servers: every one in ~/.claude.json's user-level mcpServers, plus the ones set for
// the log-cli project, minus any in LIFE_MCP_SKIP (comma-separated, in .env.local).
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';
import { localEnv } from '../utils/env.ts';
import { MCP_CAP } from './constants.ts';
import { clip as clipTo } from './clip.ts';
import type { LifeMcp, McpCallArgs, McpDescribeArgs, McpListArgs, McpServers } from './types.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

// The servers Claude has, by name.
export function mcpServers(repo: string): McpServers {
  const file = resolve(homedir(), '.claude.json');
  if (!existsSync(file)) return {};
  let j: unknown;
  try {
    j = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
  const root = isRecord(j) ? j : {};
  // Each entry is taken as ~/.claude.json writes it; only its being an object is checked.
  const servers = (v: unknown): McpServers => (isRecord(v) ? (v as McpServers) : {});
  // The game's own task list, as a server like any other (scripts/tasksMcp.ts, engine/tasks/).
  const all: McpServers = { tasks: { command: process.execPath, args: [resolve(repo, 'scripts/tasksMcp.ts')] }, ...servers(root.mcpServers) };
  for (const [path, p] of Object.entries(isRecord(root.projects) ? root.projects : {})) if (/log-cli$/i.test(path)) Object.assign(all, servers(isRecord(p) ? p.mcpServers : undefined));
  const skip = new Set(String(localEnv(repo, 'LIFE_MCP_SKIP') ?? process.env.LIFE_MCP_SKIP ?? 'bhw').split(',').map((s) => s.trim()).filter(Boolean));
  for (const name of skip) delete all[name];
  return all;
}

export function createMcp(repo: string): LifeMcp {
  const clients = new Map<string, Promise<Client>>(); // name -> Promise<Client>
  const toolLists = new Map<string, Tool[]>(); // name -> tools
  const servers = () => mcpServers(repo);

  function connect(name: string): Promise<Client> {
    const have = clients.get(name);
    if (have) return have;
    const cfg = servers()[name];
    if (!cfg) return Promise.reject(new Error(`No MCP server called ${name}. Servers: ${Object.keys(servers()).join(', ')}`));
    const job = (async () => {
      const client = new Client({ name: 'disco-elysium-life', version: '1.0.0' });
      const transport = cfg.url
        ? new StreamableHTTPClientTransport(new URL(cfg.url), { requestInit: { headers: cfg.headers ?? {} } })
        // A server without a url is started from its command (the SDK fails the connect if there is none).
        : new StdioClientTransport({ command: cfg.command as string, args: cfg.args ?? [], env: { ...process.env, ...(cfg.env ?? {}) } as Record<string, string>, stderr: 'ignore' });
      await Promise.race([client.connect(transport), new Promise<never>((_, no) => setTimeout(() => no(new Error(`${name} took too long to start`)), 60_000))]);
      console.log(`[life] mcp: connected to ${name}`);
      return client;
    })();
    job.catch(() => clients.delete(name)); // try again next time
    clients.set(name, job);
    return job;
  }

  async function tools(name: string): Promise<Tool[]> {
    const have = toolLists.get(name);
    if (have) return have;
    const client = await connect(name);
    const list: Tool[] = [];
    let cursor: string | undefined;
    do {
      const page = await client.listTools(cursor ? { cursor } : undefined);
      list.push(...page.tools);
      cursor = page.nextCursor;
    } while (cursor);
    toolLists.set(name, list);
    return list;
  }

  const clip = (s: string, cap = MCP_CAP): string => clipTo(s, cap);
  const short = (d: unknown): string => String(d ?? '').replace(/\s+/g, ' ').slice(0, 160);

  return {
    names: () => Object.keys(servers()),
    // mcp_list: the servers, or one server's tools (filtered by words if given).
    async list({ server, filter }: McpListArgs = {}) {
      if (!server) return `MCP servers: ${Object.keys(servers()).join(', ')}. Give server to see its tools.`;
      const all = await tools(server);
      const words = String(filter ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const hit = words.length ? all.filter((t) => words.every((w) => `${t.name} ${t.description ?? ''}`.toLowerCase().includes(w))) : all;
      return clip(`${server}: ${hit.length} of ${all.length} tools${words.length ? ` matching "${filter}"` : ''}\n${hit.map((t) => `- ${t.name}: ${short(t.description)}`).join('\n')}`);
    },
    // mcp_describe: one tool's description and input schema.
    async describe({ server, tool }: McpDescribeArgs) {
      const t = (await tools(String(server))).find((x) => x.name === tool);
      if (!t) return `No tool ${tool} on ${server}. Use mcp_list with server=${server}.`;
      return clip(`${server}.${t.name}\n${t.description ?? ''}\n\nInput schema:\n${JSON.stringify(t.inputSchema ?? {}, null, 1)}`);
    },
    // mcp_call: call it; the answer's text parts, joined.
    async call({ server, tool, arguments: args = {} }: McpCallArgs, cap?: number) {
      const client = await connect(String(server));
      const out = await Promise.race([client.callTool({ name: String(tool), arguments: args ?? {} }), new Promise<never>((_, no) => setTimeout(() => no(new Error(`${server}.${tool} took over 120 s`)), 120_000))]);
      // The SDK checked its shape; an old server may answer toolResult instead of content.
      const content: CallToolResult['content'] = Array.isArray(out.content) ? out.content : [];
      const text = content.map((c) => (c.type === 'text' ? c.text : c.type === 'image' ? '[image]' : JSON.stringify(c))).join('\n');
      return clip(`${out.isError ? 'Error: ' : ''}${text || JSON.stringify(out.structuredContent ?? out)}`, cap);
    },
    async close() {
      for (const c of clients.values()) (await c.catch(() => null))?.close?.().catch?.(() => {});
    },
  };
}

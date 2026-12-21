// Searching your messages through hosted log, signed in: the same `search` tool the CLI
// runs, called on log's MCP server with your token. Only from the server (log's MCP server
// refuses browser requests from other sites). It answers while your log workspace is online.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { HOSTED_MCP } from './constants.ts';
import { accessToken } from './oauth.ts';
import type { LogSearchResult } from '../search/types.ts';

async function connect(token: string): Promise<Client> {
  const client = new Client({ name: 'discokit', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(HOSTED_MCP), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  return client;
}

// The text a tool answered with.
const textOf = (result: unknown): string => {
  const content = (result as { content?: unknown })?.content;
  return Array.isArray(content) ? content.map((c) => (c && typeof c === 'object' && 'text' in c ? String((c as { text: unknown }).text) : '')).join('') : '';
};

export async function hostedSearch(repo: string, query: string, limit: number): Promise<LogSearchResult> {
  const token = await accessToken(repo);
  if (!token) throw new Error('Not signed in with log');
  const client = await connect(token);
  try {
    const result = await client.callTool({ name: 'search', arguments: { query, limit, json: true } });
    const text = textOf(result);
    if ((result as { isError?: boolean }).isError) throw new Error(`log search: ${text.slice(0, 200)}`);
    const parsed = JSON.parse(text) as Partial<LogSearchResult>;
    return { ms: parsed.ms, hits: Array.isArray(parsed.hits) ? parsed.hits : [] };
  } finally {
    await client.close().catch(() => {});
  }
}

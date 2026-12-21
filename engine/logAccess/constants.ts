// Where log lives: on this computer (the CLI and its database), or hosted (log's MCP server,
// which outside apps reach with "Sign in with log": OAuth 2.1 with PKCE).
import { resolve } from 'node:path';
import { homedir } from 'node:os';

export const LOG_CLI = process.env.LOG_CLI ?? resolve(homedir(), '.bun/bin/log.exe');

export const HOSTED_ORIGIN = process.env.LOG_HOSTED_ORIGIN ?? 'https://mcp.listeningkit.com';
export const HOSTED_MCP = `${HOSTED_ORIGIN}/mcp`;
// Read-only: DiscoKit searches your messages, it never sends anything.
export const SCOPE = 'log:read';
export const CLIENT_NAME = 'DiscoKit';

// The sign-in, kept on this computer (gitignored): the registered client and your tokens.
export const AUTH_FILE = 'data/logAuth.json';
// A token this close to expiring is refreshed first.
export const REFRESH_EARLY_MS = 60_000;

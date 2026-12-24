// The writer's tools as types: their names, the schema each is offered with, the arguments
// each call carries (the model's JSON, as the schema declares it: nothing checks it, so the
// runners still turn every value into text themselves), and what a call answers.

export type ToolName =
  | 'read'
  | 'write'
  | 'edit'
  | 'bash'
  | 'web_search'
  | 'treg_search'
  | 'treg_get'
  | 'treg_call'
  | 'mcp_list'
  | 'mcp_describe'
  | 'mcp_call'
  | 'web_read'
  | 'messages_waiting'
  | 'messages_with'
  | 'log_guide'
  | 'log_voice'
  | 'reload';

// One parameter of a tool, in JSON Schema.
export type ToolProperty = {
  type: string;
  description?: string;
  additionalProperties?: boolean;
  items?: { type: string };
};

export type ToolParameters = {
  type: 'object';
  properties: Record<string, ToolProperty>;
  required?: string[];
};

// A tool as written in definitions.ts, before the shared "about" is added.
export type ToolSpec = {
  name: ToolName;
  description: string;
  parameters: ToolParameters;
};

// A tool as offered to SubQ (the OpenAI-style function tool).
export type ToolDefinition = {
  type: 'function';
  function: ToolSpec;
};

// Every call may say what it's doing, in a few words for the page.
interface About {
  about?: string;
}

export interface ReadArgs extends About { path?: string; offset?: number; limit?: number }
export interface WriteArgs extends About { path?: string; content?: string }
export interface EditArgs extends About { path?: string; old_text?: string; new_text?: string }
export interface BashArgs extends About { command?: string }
export interface WebSearchArgs extends About { query?: string }
export interface WebReadArgs extends About { url?: string }
export interface TregSearchArgs extends About { query?: string }
export interface TregGetArgs extends About { id?: string }
export interface TregCallArgs extends About {
  id?: string;
  query?: Record<string, unknown> | null;
  method?: string;
  body?: Record<string, unknown> | null;
}
export interface McpListArgs extends About { server?: string; filter?: string }
export interface McpDescribeArgs extends About { server?: string; tool?: string }
export interface McpCallArgs extends About { server?: string; tool?: string; arguments?: Record<string, unknown> | null }

export interface MessagesWaitingArgs extends About { platform?: string; limit?: number }
export interface MessagesWithArgs extends About { platform?: string; who?: string; limit?: number }

export interface LogGuideArgs extends About { ask?: string; useCase?: string; topic?: string }
export interface LogVoiceArgs extends About { to?: string; with?: string; text?: string; options?: string[]; context?: string; publicReply?: boolean }

export interface ReloadArgs extends About { title?: string; changes?: string[]; voice?: string; line?: string }

export interface ToolArgs {
  read: ReadArgs;
  write: WriteArgs;
  edit: EditArgs;
  bash: BashArgs;
  web_search: WebSearchArgs;
  treg_search: TregSearchArgs;
  treg_get: TregGetArgs;
  treg_call: TregCallArgs;
  mcp_list: McpListArgs;
  mcp_describe: McpDescribeArgs;
  mcp_call: McpCallArgs;
  web_read: WebReadArgs;
  messages_waiting: MessagesWaitingArgs;
  messages_with: MessagesWithArgs;
  log_guide: LogGuideArgs;
  log_voice: LogVoiceArgs;
  reload: ReloadArgs;
}

// What one tool answers: always text, sometimes later.
export type ToolResult = string | Promise<string>;

export type ToolRunners = { [K in ToolName]: (args: ToolArgs[K]) => ToolResult };

// What createTools returns: run one call by name; always answers with text, never throws.
export type LifeTools = (name: string, args?: unknown) => Promise<string>;

// What a call is doing, for the page: the raw command (for the fold) and plain words.
export interface CallDescription {
  what: string;
  doing: string;
}

// The arguments describeCall looks at: any call's, as they came.
export type CallArgs = Record<string, unknown>;

// One MCP server as ~/.claude.json writes it: a url (HTTP) or a command (stdio).
export interface McpServerConfig {
  url?: string;
  headers?: Record<string, string>;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
}

export type McpServers = Record<string, McpServerConfig>;

// What createMcp returns: the three mcp_ tools, plus the server names and a close.
export interface LifeMcp {
  names(): string[];
  list(args?: McpListArgs): Promise<string>;
  describe(args: McpDescribeArgs): Promise<string>;
  call(args: McpCallArgs, cap?: number): Promise<string>;
  close(): Promise<void>;
}

// Where the tools may reach, worked out once per game (scope.ts).
export interface ToolScope {
  work: string;
  readable: string[];
  repos: string;
  inside(p: string, roots: string[]): boolean;
  open(): boolean;
  where(p: unknown): string;
}

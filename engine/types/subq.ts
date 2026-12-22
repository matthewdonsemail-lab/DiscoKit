// SubQ Savant's chat API, as much of it as the game uses.

export interface ToolCall {
  id: string;
  type?: 'function';
  function?: { name?: string; arguments?: string };
}

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[]; reasoning?: string }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
  completion_tokens_details?: { reasoning_tokens?: number };
  // The biggest single request, across a turn's rounds.
  largest?: number;
}

export interface AssistantMessage {
  content?: string | null;
  tool_calls?: ToolCall[];
  reasoning?: string;
}

export interface SavantResult {
  text: string;
  usage: Usage;
  finish?: string;
  message: AssistantMessage;
  // How long the first word of the answer took, reading and reasoning included.
  firstMs?: number;
  // With tools: the whole conversation, lookups included.
  convo?: ChatMessage[];
}

// The tool definitions sent with a request (tools/definitions.ts).
export type ToolDefinition = Record<string, unknown>;

// Runs one tool call and returns what it found, as text.
export type CallTool = (name: string, args: Record<string, unknown>) => Promise<string>;

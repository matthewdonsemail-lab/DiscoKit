// Small helpers for the Vite dev server's routes (Connect middleware).
import type { IncomingMessage, ServerResponse } from 'node:http';

export async function readBody<T>(req: IncomingMessage): Promise<T> {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || '{}') as T;
}

export function sendJson(res: ServerResponse, code: number, body: unknown): void {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export const errorText = (e: unknown): string => String((e as Error)?.message ?? e);

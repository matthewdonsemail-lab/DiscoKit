// The writing pass's reply: JSON with the lines, the options and maybe a thought.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { jsonrepair } from 'jsonrepair';
import { REPO_FILES } from '../constants/files.ts';
import { subqRepo } from './key.ts';
import type { SavantResult } from '../types/index.ts';

export interface ReplyLine {
  skill?: string;
  text?: string;
}

export interface ReplyOption {
  text?: string;
  skill?: string;
  difficulty?: string;
  red?: boolean;
}

export interface Reply {
  lines?: ReplyLine[];
  options?: ReplyOption[];
  thought?: string | null;
}

// As written; failing that, with small slips mended (a stray or missing bracket, a bare
// quote, a trailing comma), so one wrong brace doesn't throw away a good turn. If the
// mend loses the options, the parts are pulled out one by one.
export function parseReply(text: string): Reply {
  const body = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  try {
    return JSON.parse(body) as Reply;
  } catch (first) {
    let fixed: Reply | null = null;
    try {
      fixed = JSON.parse(jsonrepair(body)) as Reply;
    } catch {}
    const part = (key: string): unknown => {
      const at = body.indexOf(`"${key}"`);
      if (at < 0) return null;
      const open = body.indexOf('[', at);
      if (open < 0) return null;
      let depth = 0, inStr = false;
      for (let i = open; i < body.length; i++) {
        const c = body[i];
        if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
        if (c === '"') inStr = true;
        else if (c === '[') depth++;
        else if (c === ']' && --depth === 0) { try { return JSON.parse(jsonrepair(body.slice(open, i + 1))); } catch { return null; } }
      }
      return null;
    };
    const lines = fixed?.lines ?? part('lines');
    const options = fixed?.options ?? part('options');
    if (!Array.isArray(lines) || !lines.length) throw first;
    console.log('[life] reply had a JSON slip; mended');
    return { ...(fixed ?? {}), lines: lines as ReplyLine[], options: Array.isArray(options) ? (options as ReplyOption[]) : [], thought: fixed?.thought ?? null };
  }
}

// A reply that didn't parse, kept for a look: data/replies/<time>.txt.
export function keepFailed(out: SavantResult, err: Error): void {
  try {
    const dir = resolve(subqRepo(), REPO_FILES.replies);
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`), `finish: ${out.finish}\nerror: ${err.message}\n\n${out.text}`);
  } catch {}
  console.error('[life] reply did not parse:', out.finish, err.message);
}

// The writing pass's reply: JSON with the lines, the options and maybe a thought.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REPO_FILES } from '../constants/files.ts';
import { subqRepo } from './key.ts';
import type { SavantResult } from '../types/index.ts';

export type { Reply, ReplyLine, ReplyOption } from './parse.ts';
export { parseReply } from './parse.ts';

// A reply that didn't parse, kept for a look: data/replies/<time>.txt.
export function keepFailed(out: SavantResult, err: Error): void {
  try {
    const dir = resolve(subqRepo(), REPO_FILES.replies);
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`), `finish: ${out.finish}\nerror: ${err.message}\n\n${out.text}`);
  } catch {}
  console.error('[life] reply could not be used:', out.finish, err.message);
}

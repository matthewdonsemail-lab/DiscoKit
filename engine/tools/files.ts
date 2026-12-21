// read, write and edit: a slice of a text file as numbered lines, a whole file written, one
// exact piece of text replaced. In safe mode read keeps to ~/.buzz, ~/.logCli and the game
// repo (no keys, databases or binaries), and write and edit keep to data/agent/.
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import { clip } from './clip.ts';
import type { EditArgs, ReadArgs, ToolScope, WriteArgs } from './types.ts';

export function createFileTools({ work, readable, inside, open, where }: ToolScope) {
  return {
    read({ path, offset = 1, limit = 120 }: ReadArgs): string {
      const p = where(path);
      if (!open() && !inside(p, readable)) return `Not allowed: read reaches ~/.buzz (your REPOS and notes), ~/.logCli and the game repo.`;
      if (!open() && /\.env|secret|keystore|credential|token|password|\.pem$|id_rsa|\.ssh[\\/]|auth\.json|cookies?|\.db$|\.safetensors$|\.(mp3|wav|ogg|png|jpe?g)$/i.test(p)) return 'Not allowed: keys, secrets, databases and binary files are off limits (use bash sqlite3 -readonly for a database).';
      if (!existsSync(p) || !statSync(p).isFile()) return `No such file: ${path}`;
      const lines = readFileSync(p, 'utf8').split(/\r?\n/);
      const from = Math.max(1, offset);
      return clip(lines.slice(from - 1, from - 1 + limit).map((l, i) => `${from + i}\t${l}`).join('\n') + (from - 1 + limit < lines.length ? `\n… ${lines.length} lines in all` : ''));
    },
    write({ path, content }: WriteArgs): string {
      const p = where(path);
      if (!open() && !inside(p, [work])) return 'Not allowed: write only works inside data/agent/.';
      mkdirSync(resolve(p, '..'), { recursive: true });
      writeFileSync(p, String(content ?? ''));
      return `Wrote ${inside(p, [work]) ? relative(work, p).split(sep).join('/') : p} (${String(content ?? '').length} characters).`;
    },
    edit({ path, old_text, new_text }: EditArgs): string {
      const p = where(path);
      if (!open() && !inside(p, [work])) return 'Not allowed: edit only works inside data/agent/.';
      if (!existsSync(p)) return `No such file: ${path}`;
      const text = readFileSync(p, 'utf8');
      const n = text.split(String(old_text)).length - 1;
      if (n !== 1) return `old_text must appear exactly once; it appears ${n} times.`;
      writeFileSync(p, text.replace(String(old_text), String(new_text ?? '')));
      return `Edited ${inside(p, [work]) ? relative(work, p).split(sep).join('/') : p}.`;
    },
  };
}

// The spoken lines on disk (data/voice/lines/<16 hex>.mp3): served at /api/voice/<file>.mp3,
// and found by name.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ServeRequest, ServeResponse } from './types.ts';

export type Lines = {
  serve(req: ServeRequest, res: ServeResponse, next: () => void): void;
  fileOf(name: string): string | null;
};

export function createLines(linesDir: string): Lines {
  // Serves the spoken lines at /api/voice/<file>.mp3.
  function serve(req: ServeRequest, res: ServeResponse, next: () => void): void {
    const m = /^\/api\/voice\/([0-9a-f]{16}\.mp3)$/.exec((req.url ?? '').split('?')[0]!);
    if (!m) return next();
    const file = resolve(linesDir, m[1]!);
    if (!existsSync(file)) return next();
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'max-age=31536000, immutable');
    res.end(readFileSync(file));
  }

  // A spoken line's file on disk, by its name (<16 hex>.mp3), or null.
  const fileOf = (name: string): string | null => (/^[0-9a-f]{16}\.mp3$/.test(name) && existsSync(resolve(linesDir, name)) ? resolve(linesDir, name) : null);

  return { serve, fileOf };
}

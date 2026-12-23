// One transcript per dialogue: every line, as it is generated, appended to
// data/transcripts/thread-<id>.jsonl. The split is only inspectable afterwards -- a feeling can't
// be audited, a file can -- and appending as it happens is what keeps a long dialogue readable:
// the entry is written when it is said, not gathered up and written at the end.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface TranscriptEntry {
  at: string; // when it was written, ISO
  thread: number; // the dialogue
  turn: number; // which exchange in it
  seq: number; // its place in the dialogue
  who: string; // the voice
  id: string | null; // the skill's id, or thought:<id>
  check: string | null;
  text: string;
  // What it said again from the lines before it, from the repeat check (prompt/repeat.ts).
  repeats?: string[];
}

export const transcriptFile = (repo: string, thread: number) => resolve(repo, 'data', 'transcripts', `thread-${thread}.jsonl`);

// Writes one entry. Returns the file, or null if the disk said no -- the turn goes on either way.
export function appendTranscript(repo: string, entry: TranscriptEntry): string | null {
  const file = transcriptFile(repo, entry.thread);
  try {
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${JSON.stringify(entry)}\n`);
    return file;
  } catch {
    return null;
  }
}

// The dialogue so far, oldest first, for a voice that has to look back through it.
export function readTranscript(repo: string, thread: number): TranscriptEntry[] {
  try {
    return readFileSync(transcriptFile(repo, thread), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as TranscriptEntry);
  } catch {
    return [];
  }
}

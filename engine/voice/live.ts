// Lines being spoken right now, so the page can play one while the rest of it is still being
// made: the finished sound (44.1 kHz stereo, 16 bit) as it comes out of the mastering, kept
// from its start for anyone who asks part way through. Once it's done, its MP3 is on disk.
export const LIVE_TYPE = 'audio/L16;rate=44100;channels=2';

type Line = { chunks: Uint8Array[]; done: boolean; tell: Set<() => void> };

export type LiveLines = {
  begin(file: string): { add(chunk: Uint8Array): void; end(): void };
  // The line's sound from its start, or null if it isn't being made now.
  stream(file: string): ReadableStream<Uint8Array> | null;
  // Once it's no longer being made.
  settled(file: string): Promise<void>;
};

export function createLiveLines(): LiveLines {
  const lines = new Map<string, Line>();
  const tellAll = (l: Line) => { for (const t of [...l.tell]) t(); };

  function begin(file: string) {
    const l: Line = { chunks: [], done: false, tell: new Set() };
    lines.set(file, l);
    return {
      add(chunk: Uint8Array) { l.chunks.push(chunk); tellAll(l); },
      end() { l.done = true; if (lines.get(file) === l) lines.delete(file); tellAll(l); },
    };
  }

  function stream(file: string) {
    const l = lines.get(file);
    if (!l) return null;
    let i = 0;
    let wake: (() => void) | null = null;
    const heard = () => wake?.();
    l.tell.add(heard);
    return new ReadableStream<Uint8Array>({
      async pull(c) {
        while (i >= l.chunks.length && !l.done) await new Promise<void>((ok) => (wake = ok));
        if (i < l.chunks.length) c.enqueue(l.chunks[i++]!);
        else { l.tell.delete(heard); c.close(); }
      },
      cancel() { l.tell.delete(heard); },
    });
  }

  async function settled(file: string) {
    const l = lines.get(file);
    while (l && !l.done) await new Promise<void>((ok) => { const t = () => { l.tell.delete(t); ok(); }; l.tell.add(t); });
  }
  return { begin, stream, settled };
}

// A turn's events as they come, one JSON object a line, over a connection that may drop: a
// phone changing network, Wi-Fi blinking, a turn that works for ten minutes. The turn goes on
// at the server whatever happens here, and it keeps every event, so a dropped connection is
// opened again from the first event this page hasn't had.

// The server sends an empty line every 15 s while nothing is happening (api/turn/route.ts):
// this long without anything, and the connection is dead even if nobody has said so.
const SILENT = 45_000;
// How long it goes on trying with no answer at all.
const PATIENCE = 3 * 60_000;
const waitFor = (tries: number) => Math.min(5000, 500 * 2 ** tries);

export interface Again {
  // The turn from its `after`th event on. 404: the server doesn't know it (it restarted).
  open(id: string, after: number): Promise<Response>;
  wait?(ms: number): Promise<void>;
  silent?: number;
  patience?: number;
}

export async function readTurn(first: Response, handle: (event: unknown) => void, { open, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), silent = SILENT, patience = PATIENCE }: Again): Promise<void> {
  const id = first.headers.get('X-Turn'); // none: nothing to come back to, so a drop is an error
  let had = 0;

  async function read(res: Response) {
    const reader = res.body!.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
    let buf = ''; // a line cut in half goes with its connection: it comes again whole
    for (;;) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const dead = new Promise<never>((_, no) => { if (id) timer = setTimeout(() => no(new Error('the connection went quiet')), silent); });
      const got = await Promise.race([reader.read(), dead])
        .catch((e) => { void reader.cancel().catch(() => {}); throw e; })
        .finally(() => clearTimeout(timer));
      if (got.done) return;
      buf += got.value;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const raw = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!raw) continue;
        had++;
        const event: unknown = JSON.parse(raw);
        try { handle(event); } catch (e) { throw new Shown(e as Error); }
      }
    }
  }

  let res: Response | null = first;
  let lostAt = 0, tries = 0;
  for (;;) {
    try {
      if (!res) {
        res = await open(id!, had);
        if (res.status === 404) throw new Shown(new Error('the game restarted before this was finished.'));
        if (!res.ok) throw new Error(String(res.status));
        lostAt = tries = 0;
      }
      return await read(res);
    } catch (e) {
      if (e instanceof Shown) throw e.cause;
      if (!id) throw e;
      res = null;
      lostAt ||= Date.now();
      if (Date.now() - lostAt >= patience) throw new Error('the connection to the game was lost. It carries on without you: reload the page to catch up.');
      await wait(waitFor(tries++));
    }
  }
}

// Something trying again won't help with.
class Shown extends Error {
  constructor(cause: Error) { super(cause.message, { cause }); }
}

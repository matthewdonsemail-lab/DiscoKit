// Work that carries on after a turn has been answered (folding the old lines away, shaping his
// thoughts): kept count of, so a restart waits for it instead of cutting it off half paid for.
// Held on globalThis, so it outlives a hot reload of the engine.
const g = globalThis as unknown as { lifeBackground?: Set<Promise<unknown>> };
const jobs = () => (g.lifeBackground ??= new Set());

export function inBackground<T>(job: Promise<T>): Promise<T> {
  const kept = job.catch(() => {}).finally(() => jobs().delete(kept));
  jobs().add(kept);
  return job;
}

// Once everything still going is done, or after ms at the latest.
export const backgroundDone = (ms: number): Promise<unknown> =>
  Promise.race([Promise.allSettled([...jobs()]), new Promise((ok) => setTimeout(ok, ms))]);

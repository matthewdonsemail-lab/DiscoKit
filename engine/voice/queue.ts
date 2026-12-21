// Promise queues: one job at a time in the order asked for, and a pacer that also keeps to
// so many jobs a minute.
import { sleep } from '../utils/async.ts';

export type Queue = <T>(fn: () => Promise<T>) => Promise<T>;

// One at a time, in order; a job runs whether the one before it worked or not.
export function createSerialQueue(): Queue {
  let queue: Promise<unknown> = Promise.resolve();
  return (fn) => {
    const p = queue.then(fn, fn);
    queue = p.catch(() => {});
    return p;
  };
}

// One at a time, no more than perMinute in any 61 s.
export function createPacer(perMinute: number): Queue {
  const times: number[] = [];
  let chain: Promise<unknown> = Promise.resolve();
  return (fn) => {
    const next = chain.then(async () => {
      while (times.length >= perMinute) {
        const wait = times[0]! + 61_000 - Date.now();
        if (wait <= 0) times.shift();
        else await sleep(wait);
      }
      times.push(Date.now());
      return fn();
    });
    chain = next.catch(() => {});
    return next;
  };
}

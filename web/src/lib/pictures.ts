// The painting's portraits in GPU memory: never more than max, counting those on their way. To
// make room, the one unused longest goes first, never one on screen. The rules are in
// plans/web/lib/prism/mount_prism.md.
type Done<T> = (picture: T | null) => void;

const WAITING = 3; // how many may wait for room: one per layer, the newest

export function createPictures<T>(o: { max: number; load: (src: string) => Promise<T | null>; free: (picture: T) => void; inUse: (src: string) => boolean }) {
  const held = new Map<string, T>(); // unused longest first
  const loading = new Map<string, Done<T>[]>();
  const waiting = new Map<string, Done<T>[]>();
  let closed = false;

  // Room for one more, dropping a picture that isn't in use if it takes that.
  function room(): boolean {
    if (held.size + loading.size < o.max) return true;
    for (const [src, picture] of held) {
      if (o.inUse(src)) continue;
      held.delete(src);
      o.free(picture);
      return true;
    }
    return false;
  }
  function start(src: string, done: Done<T>[]): void {
    loading.set(src, done);
    o.load(src).catch(() => null).then((picture) => {
      loading.delete(src);
      if (closed) {
        if (picture) o.free(picture); // it came too late: thrown away
      } else if (picture) held.set(src, picture);
      for (const f of done) f(closed ? null : picture);
      pump();
    });
  }
  // Those waiting, while there's room. Call it when a picture goes off screen, too.
  function pump(): void {
    for (const [src, done] of [...waiting]) {
      if (closed || !room()) return;
      waiting.delete(src);
      start(src, done);
    }
  }
  // done gets the picture, at once if it's held; null if it can't be loaded or isn't wanted any more.
  function want(src: string, done: Done<T>): void {
    if (closed) return done(null);
    const here = held.get(src);
    if (here) {
      held.delete(src);
      held.set(src, here); // used just now
      return done(here);
    }
    const already = loading.get(src) ?? waiting.get(src);
    if (already) return void already.push(done);
    waiting.set(src, [done]);
    pump();
    if (waiting.size > WAITING) {
      const [first, dropped] = waiting.entries().next().value!;
      waiting.delete(first);
      for (const f of dropped) f(null);
    }
  }
  return {
    want,
    pump,
    size: () => held.size + loading.size,
    has: (src: string) => held.has(src),
    close(): void {
      closed = true;
      for (const picture of held.values()) o.free(picture);
      held.clear();
      const left = [...waiting.values()].flat();
      waiting.clear();
      for (const f of left) f(null);
    },
  };
}

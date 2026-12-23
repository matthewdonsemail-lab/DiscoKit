// Loads a few things at a time, in the order asked. A browser keeps only six connections to a
// site, so what can wait (sounds, voices for later) must leave some for what you're looking at.
export function fewAtOnce(max: number) {
  const waiting: { key: string; go: () => void }[] = [];
  let running = 0;
  const next = () => { while (running < max && waiting.length) waiting.shift()!.go(); };
  return {
    // Its turn: resolves with done(), to be called once when it has finished with its connection.
    turn: (key: string) => new Promise<() => void>((ok) => {
      const go = () => {
        running++;
        let over = false;
        ok(() => { if (over) return; over = true; running--; next(); });
      };
      waiting.push({ key, go });
      next();
    }),
    // Wanted now: it doesn't wait for the others.
    now(key: string) {
      const i = waiting.findIndex((w) => w.key === key);
      if (i >= 0) waiting.splice(i, 1)[0].go();
    },
  };
}

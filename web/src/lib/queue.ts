// The queue of songs, by file name: the folder's own order until you change it. What you
// changed is kept as the order you left it in and the songs you took out.
export type Changed = { order?: string[]; out?: string[] };

// The folder's songs in the order you left them. Songs new since then come at the end.
export function arrange(files: string[], { order = [], out = [] }: Changed = {}): string[] {
  const there = new Set(files.filter((f) => !out.includes(f)));
  const kept = [...new Set(order)].filter((f) => there.has(f));
  const placed = new Set(kept);
  const all = [...kept, ...files.filter((f) => there.has(f) && !placed.has(f))];
  return all.length ? all : files; // everything taken out: start over, rather than nothing at all
}

export function move(list: string[], from: number, to: number): string[] {
  const at = Math.max(0, Math.min(list.length - 1, to));
  if (from === at || from < 0 || from >= list.length) return list;
  const next = [...list];
  next.splice(at, 0, ...next.splice(from, 1));
  return next;
}

// To straight after the one playing.
export function playNext(list: string[], file: string, playing: string): string[] {
  if (file === playing || !list.includes(file)) return list;
  const rest = list.filter((f) => f !== file);
  rest.splice(rest.indexOf(playing) + 1, 0, file);
  return rest;
}

// The one playing first, then all the others in any order.
export function shuffle(list: string[], playing: string, random = Math.random): string[] {
  const rest = list.filter((f) => f !== playing);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return list.includes(playing) ? [playing, ...rest] : rest;
}

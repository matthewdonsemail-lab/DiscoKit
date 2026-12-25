// The pictures, videos and sounds a tool call names: every path in what was run and in what came
// back that ends like one, each worked out from where the command stood. Pure: whether they're
// really there is for the server to look (server/media.ts).

export type MediaKind = 'image' | 'video' | 'sound';
// id: what the page asks for it by. made: this call wrote it, or it's what the call was about,
// not one more name in a list.
export type Media = { id: string; kind: MediaKind; name: string; made: boolean };

const KINDS: Record<string, MediaKind> = {
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', bmp: 'image', avif: 'image',
  mp4: 'video', mov: 'video', webm: 'video', mkv: 'video', m4v: 'video', avi: 'video', gif: 'video',
  mp3: 'sound', wav: 'sound', m4a: 'sound', ogg: 'sound', flac: 'sound', aac: 'sound', opus: 'sound',
};
const EXT = Object.keys(KINDS).join('|');
export const kindOf = (path: string): MediaKind | null => KINDS[/\.(\w+)$/.exec(path)?.[1]?.toLowerCase() ?? ''] ?? null;

const QUOTED = new RegExp(`(["'\`])([^"'\`\\n]{1,300}?\\.(?:${EXT}))\\1`, 'gi');
const BARE = new RegExp(`(?:[A-Za-z]:)?[^\\s"'\`|<>(),;:*?$={}\\[\\]]{1,300}\\.(?:${EXT})(?![\\w-]|\\.\\w)`, 'gi');

// Slashes one way, ~ and /c/ as this computer has them.
export function plainPath(p: string, home: string): string {
  return p.replace(/\\+/g, '/').replace(/^~(?=\/|$)/, home.replace(/\\/g, '/')).replace(/^\/([a-z])\//i, (_, d: string) => `${d.toUpperCase()}:/`);
}
const whole = (p: string) => /^([A-Za-z]:)?\//.test(p);
// From a folder, with its ./ and ../ taken out.
export function from(base: string, p: string): string {
  const out: string[] = [];
  for (const x of (whole(p) ? p : `${base}/${p}`).split('/')) {
    if (x === '..') out.pop();
    else if (x !== '.' && (x || !out.length)) out.push(x);
  }
  return out.join('/');
}

export function named(text: string): string[] {
  const found = new Map<number, string>();
  const left = text.replace(QUOTED, (all, _q, p: string, at: number) => {
    if (/[*$]|:\/\//.test(p)) return ' '.repeat(all.length);
    found.set(at, p);
    return ' '.repeat(all.length);
  }).replace(/\bhttps?:\/\/\S+/g, (u) => ' '.repeat(u.length));
  for (const m of left.matchAll(BARE)) found.set(m.index, m[0]);
  return [...new Set([...found].sort((a, b) => a[0] - b[0]).map(([, p]) => p))];
}

// Where a command stood: each folder it went into, and each it was given to look in.
export function folders(command: string, start: string, home: string): string[] {
  const out = [start];
  let at = start;
  for (const part of command.split(/&&|\|\||[;|\n]/)) {
    const words = (part.trim().match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((w) => w.replace(/^["']|["']$/g, ''));
    if (words[0] === 'cd' && words[1]) out.push(at = from(at, plainPath(words[1], home)));
    else for (const w of words.slice(1)) if (/[\\/]/.test(w) && !/^-|:\/\//.test(w)) out.push(from(at, plainPath(w, home)).replace(/\/$/, ''));
  }
  return [...new Set(out)];
}

// Every place each file could be, the likeliest first. asked: it's named in what was run.
export function candidates(command: string, result: string, start: string, home: string): { places: string[]; asked: boolean }[] {
  const at = folders(command, start.replace(/\\/g, '/'), home).reverse();
  const asked = named(command);
  return [...new Set([...asked, ...named(result)])].map((p) => {
    const plain = plainPath(p, home);
    return { places: whole(plain) ? [from('', plain)] : [...new Set(at.map((b) => from(b, plain)))], asked: asked.includes(p) };
  });
}

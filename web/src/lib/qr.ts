// A QR code for a short link: byte mode, the lowest error correction, versions 1 to 5 (up to
// 106 bytes), which all hold their data in one block. Gives the squares, true for dark.
const SIZES = [[19, 7], [34, 10], [55, 15], [80, 20], [108, 26]] as const; // data, check bytes

// GF(256) for the check bytes.
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a]! + LOG[b]!]! : 0);

function checkBytes(data: number[], n: number): number[] {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    gen.forEach((g, j) => { next[j]! ^= g; next[j + 1]! ^= mul(g, EXP[i]!); });
    gen = next;
  }
  const rest = [...data, ...new Array<number>(n).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const f = rest[i]!;
    if (f) gen.forEach((g, j) => { rest[i + j]! ^= mul(g, f); });
  }
  return rest.slice(data.length);
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

// How hard a pattern is to read: long runs, blocks, finder look-alikes and too much of one colour.
function penalty(m: boolean[][]): number {
  const n = m.length;
  let p = 0, dark = 0;
  for (const get of [(a: number, b: number) => m[a]![b]!, (a: number, b: number) => m[b]![a]!])
    for (let a = 0; a < n; a++) {
      let run = 1;
      let bits = '';
      for (let b = 0; b < n; b++) {
        bits += get(a, b) ? '1' : '0';
        if (b && get(a, b) === get(a, b - 1)) { if (++run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
      for (let b = 0; b + 11 <= n; b++) if (/^(10111010000|00001011101)$/.test(bits.slice(b, b + 11))) p += 40;
    }
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (m[r]![c]) dark++;
      if (r && c && m[r]![c] === m[r - 1]![c] && m[r]![c] === m[r]![c - 1] && m[r]![c] === m[r - 1]![c - 1]) p += 3;
    }
  return p + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  const v = SIZES.findIndex(([d]) => bytes.length + 2 <= d) + 1;
  if (!v) throw new Error('Too long for this QR code');
  const [room, check] = SIZES[v - 1]!;
  let bits = `0100${bytes.length.toString(2).padStart(8, '0')}${bytes.map((b) => b.toString(2).padStart(8, '0')).join('')}`;
  bits += '0'.repeat(Math.min(4, room * 8 - bits.length));
  bits += '0'.repeat((8 - (bits.length % 8)) % 8);
  const data = bits.match(/.{8}/g)!.map((b) => parseInt(b, 2));
  for (let i = 0; data.length < room; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...checkBytes(data, check)].map((b) => b.toString(2).padStart(8, '0')).join('');

  const n = 17 + 4 * v;
  const grid: (boolean | null)[][] = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null));
  const put = (r: number, c: number, on: boolean) => { if (r >= 0 && c >= 0 && r < n && c < n) grid[r]![c] = on; };
  // The three corners, with their white border.
  for (const [R, C] of [[0, 0], [0, n - 7], [n - 7, 0]] as const)
    for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      put(R + r, C + c, ring !== 2 && ring !== 4);
    }
  if (v > 1) for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) put(n - 7 + r, n - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < n - 8; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  // The format, written twice: the error correction level (01, lowest) and the mask.
  const format = (g: (boolean | null)[][], mask: number) => {
    const five = (1 << 3) | mask;
    let rem = five << 10;
    for (let i = 14; i >= 10; i--) if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
    const all = ((five << 10) | rem) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const on = !!(all & (1 << i));
      const a: [number, number] = i < 6 ? [i, 8] : i < 8 ? [i + 1, 8] : i === 8 ? [8, 7] : [8, 14 - i];
      const b: [number, number] = i < 8 ? [8, n - 1 - i] : [n - 15 + i, 8];
      g[a[0]]![a[1]] = on;
      g[b[0]]![b[1]] = on;
    }
    g[n - 8]![8] = true;
  };
  format(grid, 0);
  const fixed = grid.map((row) => row.map((x) => x !== null));

  let best: boolean[][] | null = null, least = Infinity;
  for (let k = 0; k < 8; k++) {
    const g = grid.map((row) => [...row]);
    let at = 0;
    for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
      if (right === 6) right--;
      for (let i = 0; i < n; i++) for (const c of [right, right - 1]) {
        const r = up ? n - 1 - i : i;
        if (!fixed[r]![c]) g[r]![c] = (stream[at++] === '1') !== MASKS[k]!(r, c);
      }
    }
    format(g, k);
    const p = penalty(g as boolean[][]);
    if (p < least) { least = p; best = g as boolean[][]; }
  }
  return best!;
}

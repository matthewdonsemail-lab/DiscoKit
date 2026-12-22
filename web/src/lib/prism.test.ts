// The painting's promises (plans/web/lib/prism/mount_prism.md): when it draws, and which
// portraits it holds. How it looks isn't tested here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDrawLoop } from './drawLoop.ts';
import { createPictures } from './pictures.ts';

const rng = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// A pretend screen: step() is one refresh.
function screen(hz: number) {
  const s = { now: 0, seen: true, drawn: [] as { at: number; dt: number }[], asked: null as ((n: number) => void) | null, step(n = 1) { while (n--) { s.now += 1000 / hz; const f = s.asked; s.asked = null; f?.(s.now); } } };
  const loop = createDrawLoop(() => s.seen, (dt) => { assert.ok(s.seen); s.drawn.push({ at: s.now, dt }); }, { request: (f) => { assert.equal(s.asked, null, 'two loops at once'); s.asked = f; return 1; }, cancel: () => (s.asked = null) });
  return Object.assign(s, { loop });
}

test('a 144 Hz screen draws one refresh in five, a 60 Hz one every second', () => {
  for (const [hz, frames] of [[144, 29], [60, 30], [30, 30]] as const) {
    const s = screen(hz);
    s.step(hz * 10);
    assert.ok(Math.abs(s.drawn.length / 10 - frames) < 1, `${hz} Hz drew ${s.drawn.length / 10} a second`);
  }
});

test('covered, it draws nothing and stops asking; uncovered, it draws within a tenth of a second', () => {
  const s = screen(144);
  s.step(50);
  s.seen = false;
  const before = s.drawn.length;
  s.step(144 * 60);
  assert.equal(s.drawn.length, before);
  assert.equal(s.asked, null);
  s.seen = true;
  s.loop.wake();
  const from = s.now;
  s.step(14);
  assert.ok(s.drawn.length > before && s.drawn[before]!.at - from < 100);
  assert.ok(s.drawn[before]!.dt <= 0.1); // no jump
});

test('however it is covered and uncovered, frames stay apart and it always comes back', () => {
  const rand = rng(3);
  const s = screen(144);
  for (let i = 0; i < 20000; i++) {
    if (rand() < 0.1) { s.seen = !s.seen; s.loop.wake(); }
    if (rand() < 0.1) s.loop.wake();
    s.step();
    if (s.seen) assert.ok(s.asked);
  }
  for (let i = 1; i < s.drawn.length; i++) assert.ok(s.drawn[i]!.at - s.drawn[i - 1]!.at > 31);
  s.loop.stop();
  const n = s.drawn.length;
  s.loop.wake();
  s.step(100);
  assert.equal(s.drawn.length, n);
});

// Pretend portraits, arriving when the test says so.
function shelf(max = 6) {
  const using = new Set<string>(), alive = new Set<string>(), arrive = new Map<string, (p: string | null) => void>();
  const p = createPictures<string>({
    max,
    load: (src) => new Promise((ok) => arrive.set(src, (x) => { arrive.delete(src); if (x) alive.add(x); ok(x); })),
    free: (x) => { assert.ok(alive.delete(x), 'freed twice'); assert.ok(!using.has(x), 'freed while on screen'); },
    inUse: (src) => using.has(src),
  });
  const land = async (src: string, ok = true) => { arrive.get(src)?.(ok ? src : null); await new Promise((r) => setImmediate(r)); };
  return { p, using, alive, arrive, land };
}

test('a seventh portrait drops a spare one, the one unused longest', async () => {
  const s = shelf();
  for (const x of 'abcdef') { s.p.want(x, () => {}); await s.land(x); }
  for (const x of 'abc') s.using.add(x);
  s.p.want('d', () => {}); // used again: now e is the oldest spare
  s.p.want('g', () => {});
  await s.land('g');
  assert.deepEqual([...s.alive].sort(), [...'abcdfg']);
});

test('any order of speakers, arrivals and failures: never over six, none on screen dropped, everyone answered', async () => {
  const rand = rng(11);
  const s = shelf();
  const names = Array.from({ length: 24 }, (_, i) => `skill${i}`);
  let asked = 0, answered = 0;
  for (let i = 0; i < 3000; i++) {
    const x = names[Math.floor(rand() * 24)]!;
    if (rand() < 0.5) { asked++; s.p.want(x, (t) => { answered++; if (t && rand() < 0.7) { if (s.using.size >= 3) s.using.delete([...s.using][0]!); s.using.add(t); } }); }
    else { const on = [...s.arrive.keys()]; if (on.length) await s.land(on[Math.floor(rand() * on.length)]!, rand() > 0.1); }
    s.p.pump();
    assert.ok(s.p.size() <= 6);
    for (const u of s.using) assert.ok(s.p.has(u));
  }
  while (s.arrive.size) await s.land([...s.arrive.keys()][0]!);
  assert.equal(answered, asked);
});

test('taken down, it frees every portrait, and one that arrives late too', async () => {
  const s = shelf();
  s.p.want('a', () => {});
  await s.land('a');
  let late: string | null | undefined;
  s.p.want('logic', (t) => (late = t));
  s.p.close();
  assert.equal(s.alive.size, 0);
  await s.land('logic');
  assert.equal(late, null);
  assert.equal(s.alive.size, 0);
});

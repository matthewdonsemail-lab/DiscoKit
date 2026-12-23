import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSoundLevels, type Heard, type Levels } from './soundLevels.ts';

const quiet: Heard = { bass: 0, body: 0, air: 0, room: 0, voice: 0 };
const full = { music: 1, room: 1 };
// seconds of sound at 30 frames a second; every frame's levels
function hear(f: (t: number) => Partial<Heard>, sliders = full, seconds = 10): Levels[] {
  const step = createSoundLevels();
  return Array.from({ length: seconds * 30 }, (_, i) => ({ ...step({ ...quiet, ...f(i / 30) }, sliders, 1 / 30) }));
}
const drum = (loud: number) => (t: number) => ({ bass: t % 0.5 < 0.1 ? loud : loud * 0.1, body: loud * 0.5 });
const swing = (l: Levels[]) => { const b = l.slice(150).map((x) => x.beat); return Math.max(...b) - Math.min(...b); };

test('silence moves nothing', () => {
  for (const l of hear(() => ({}))) assert.deepEqual(l, { beat: 0, body: 0, air: 0, room: 0, voice: 0, swell: 0 });
});
test('every level stays between 0 and 1, whatever it hears', () => {
  for (const l of hear((t) => ({ bass: (t * 7919) % 3, body: (t * 104729) % 9, air: (t * 1299709) % 2, room: (t * 31) % 1, voice: (t * 17) % 4 })))
    for (const v of Object.values(l)) assert.ok(v >= 0 && v <= 1, String(v));
});
test('a drum is a beat; a held note is not', () => {
  assert.ok(swing(hear(drum(0.2))) > 0.25);
  assert.ok(swing(hear(() => ({ bass: 0.2 }))) < 0.02);
});
test('a quiet song moves it as much as a loud one', () => {
  assert.ok(Math.abs(swing(hear(drum(0.05))) - swing(hear(drum(0.5)))) < 0.05);
});
test('a slider turned down moves it less, and at nothing not at all', () => {
  assert.ok(swing(hear(drum(0.2), { music: 0.1, room: 1 })) < swing(hear(drum(0.2))) / 2);
  assert.ok(hear(drum(0.2), { music: 0, room: 1 }).every((l) => l.beat === 0 && l.body === 0));
});
test('it settles when the sound stops', () => {
  const l = hear((t) => (t < 5 ? { ...drum(0.3)(t), room: 0.02, voice: 0.8 } : {})).at(-1)!;
  for (const v of Object.values(l)) assert.ok(v < 0.03, String(v));
});
test('the swell rises and falls with the music, slowly, and drums alone don’t shake it', () => {
  const l = hear((t) => ({ body: 0.1 + 0.05 * Math.sin((t * Math.PI) / 4) }), full, 24).slice(240).map((x) => x.swell);
  assert.ok(Math.max(...l) - Math.min(...l) > 0.35);
  for (let i = 1; i < l.length; i++) assert.ok(Math.abs(l[i] - l[i - 1]) < 0.04);
  const d = hear(drum(0.2), full, 20).slice(300).map((x) => x.swell);
  assert.ok(Math.max(...d) - Math.min(...d) < 0.05);
});

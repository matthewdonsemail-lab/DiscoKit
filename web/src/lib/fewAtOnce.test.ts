import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fewAtOnce } from './fewAtOnce.ts';

const settle = () => new Promise((ok) => setImmediate(ok));
function asked(max: number, keys: string[]) {
  const q = fewAtOnce(max), got: string[] = [], done: Record<string, () => void> = {};
  for (const k of keys) void q.turn(k).then((d) => { got.push(k); done[k] = d; });
  return { q, got, done };
}

test('no more than max at once, and in order', async () => {
  const { got, done } = asked(2, ['a', 'b', 'c', 'd']);
  await settle();
  assert.deepEqual(got, ['a', 'b']);
  done.b(); done.b(); // finishing twice frees one place, not two
  await settle();
  assert.deepEqual(got, ['a', 'b', 'c']);
});
test('what is wanted now jumps the queue, and everything still gets its turn', async () => {
  const { q, got, done } = asked(1, ['a', 'b', 'c']);
  await settle();
  q.now('c'); q.now('nothing');
  await settle();
  assert.deepEqual(got, ['a', 'c']);
  done.a();
  await settle();
  assert.deepEqual(got, ['a', 'c']); // c still holds its place
  done.c();
  await settle();
  assert.deepEqual(got, ['a', 'c', 'b']);
});

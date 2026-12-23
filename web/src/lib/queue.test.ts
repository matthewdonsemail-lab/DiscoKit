import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrange, move, playNext, shuffle } from './queue.ts';

const abc = ['a', 'b', 'c', 'd'];
test('the folder’s own order until it’s changed', () => assert.deepEqual(arrange(abc), abc));
test('your order is kept; new songs come at the end, deleted ones go', () => {
  assert.deepEqual(arrange(['a', 'b', 'd', 'e'], { order: ['d', 'c', 'a', 'b', 'a'] }), ['d', 'a', 'b', 'e']);
});
test('songs you took out stay out, but it never ends up empty', () => {
  assert.deepEqual(arrange(abc, { out: ['b'] }), ['a', 'c', 'd']);
  assert.deepEqual(arrange(abc, { out: abc }), abc);
});
test('moving one keeps the rest in order, and stays inside the list', () => {
  assert.deepEqual(move(abc, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(move(abc, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(move(abc, 1, 99), ['a', 'c', 'd', 'b']);
  assert.deepEqual(move(abc, 9, 0), abc);
});
test('play next puts it straight after the one playing, from either side', () => {
  assert.deepEqual(playNext(abc, 'd', 'a'), ['a', 'd', 'b', 'c']);
  assert.deepEqual(playNext(abc, 'a', 'c'), ['b', 'c', 'a', 'd']);
  assert.deepEqual(playNext(abc, 'b', 'b'), abc);
});
test('shuffled, it’s the same songs, the one playing first', () => {
  const s = shuffle(abc, 'c', () => 0);
  assert.equal(s[0], 'c');
  assert.deepEqual([...s].sort(), abc);
  assert.notDeepEqual(s, ['c', 'a', 'b', 'd']);
});

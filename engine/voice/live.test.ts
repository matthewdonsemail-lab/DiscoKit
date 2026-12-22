import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLiveLines } from './live.ts';

test('a line is heard from its start by anyone who asks while it is made', async () => {
  const live = createLiveLines();
  assert.equal(live.stream('a'), null);
  const l = live.begin('a');
  l.add(new Uint8Array([1]));
  const late = new Response(live.stream('a')!).arrayBuffer();
  l.add(new Uint8Array([2]));
  const later = new Response(live.stream('a')!).arrayBuffer();
  let settled = false;
  const s = live.settled('a').then(() => (settled = true));
  setTimeout(() => { assert.equal(settled, false); l.add(new Uint8Array([3])); l.end(); }, 20);
  assert.deepEqual([...new Uint8Array(await late)], [1, 2, 3]);
  assert.deepEqual([...new Uint8Array(await later)], [1, 2, 3]);
  await s;
  assert.equal(live.stream('a'), null);
  await live.settled('a');
});

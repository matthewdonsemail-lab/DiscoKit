import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTurn } from './turnStream.ts';

const all = ['a', 'b', 'c', 'd', 'e'];
const lines = (from: number, to = all.length) => all.slice(from, to).map((x) => JSON.stringify(x) + '\n').join('');
// A response that says this much, then ends, drops, or hangs.
const says = (text: string, then: 'end' | 'drop' | 'hang' = 'end', init: ResponseInit = { headers: { 'X-Turn': 't1' } }) => {
  let said = false;
  return new Response(new ReadableStream({
    pull(c) {
      if (!said) { said = true; return c.enqueue(new TextEncoder().encode(text)); }
      if (then === 'end') return c.close();
      if (then === 'drop') return c.error(new TypeError('network error'));
      return new Promise(() => {});
    },
  }), init);
};
const wait = async () => {};

test('a turn that never drops is read once', async () => {
  const got: unknown[] = [];
  await readTurn(says(lines(0)), (e) => got.push(e), { open: () => assert.fail('opened again'), wait });
  assert.deepEqual(got, all);
});
test('dropped half-way through a line, it goes on from the first event it never had', async () => {
  const got: unknown[] = [], asked: unknown[] = [];
  await readTurn(says(lines(0, 2) + '"c', 'drop'), (e) => got.push(e), { open: async (...a) => (asked.push(a), says(lines(a[1]))), wait });
  assert.deepEqual(got, all);
  assert.deepEqual(asked, [['t1', 2]]);
});
test('it keeps trying while the server can’t be reached, and through another drop', async () => {
  const got: unknown[] = [];
  let n = 0;
  await readTurn(says(lines(0, 1), 'drop'), (e) => got.push(e), {
    open: async (_, after) => { n++; if (n < 4) throw new TypeError('Failed to fetch'); return n === 4 ? says(lines(after, 3), 'drop') : says(lines(after)); }, wait });
  assert.deepEqual(got, all);
  assert.equal(n, 5);
});
test('a connection that goes quiet is opened again; an empty line keeps it alive', async () => {
  const got: unknown[] = [];
  await readTurn(says('\n' + lines(0, 3), 'hang'), (e) => got.push(e), { open: async (_, after) => says('\n\n' + lines(after)), wait, silent: 20 });
  assert.deepEqual(got, all);
});
test('the server forgot it, or never answers: it says so', async () => {
  await assert.rejects(readTurn(says('', 'drop'), () => {}, { open: async () => new Response('', { status: 404 }), wait }), /restarted/);
  await assert.rejects(readTurn(says('', 'drop'), () => {}, { open: async () => { throw new Error('no'); }, wait, patience: 0 }), /connection to the game was lost/);
});
test('without a turn to come back to, a drop is the error it was; a broken event isn’t retried', async () => {
  await assert.rejects(readTurn(says(lines(0, 1), 'drop', {}), () => {}, { open: () => assert.fail('opened again'), wait }), /network error/);
  await assert.rejects(readTurn(says(lines(0)), () => { throw new Error('bad event'); }, { open: () => assert.fail('opened again'), wait }), /bad event/);
});

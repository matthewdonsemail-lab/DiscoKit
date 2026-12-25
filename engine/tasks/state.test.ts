// The states a task can be in and the moves between them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asState, canGo, isClosed, move, outOfTime, stateLine } from './state.ts';

test('the machine allows the endings, and refuses nonsense', () => {
  assert.equal(move('open', 'done'), 'done');
  assert.equal(move('open', 'failed'), 'failed');
  assert.equal(move('open', 'expired'), 'expired');
  assert.equal(move('claimed', 'expired'), 'expired');
  assert.equal(move('done', 'done'), 'done');
  assert.equal(move('done', 'failed'), null); // a closed one is reopened first
  assert.equal(move('failed', 'open'), 'open');
  assert.equal(move('expired', 'open'), 'open');
  assert.equal(move('dropped', 'open'), 'open');
  assert.equal(canGo('claimed', 'open'), true);
});

test('a stored word is read as a state', () => {
  assert.equal(asState('claimed'), 'claimed');
  assert.equal(asState('expired'), 'expired');
  assert.equal(asState(undefined, '2026-12-23T00:00:00Z'), 'done');
  assert.equal(asState('something else'), 'open');
});

test('the closed ones are kept, but are not work', () => {
  assert.deepEqual(['done', 'failed', 'expired', 'dropped'].map((s) => isClosed(s as never)), [true, true, true, true]);
  assert.equal(isClosed('open'), false);
  assert.equal(isClosed('claimed'), false);
});

test('an open task past its due time is out of time, a closed one never is', () => {
  const now = new Date('2026-12-24T00:00:00Z');
  assert.equal(outOfTime({ status: 'open', dueAt: '2026-12-23T00:00:00Z' }, now), true);
  assert.equal(outOfTime({ status: 'claimed', dueAt: '2026-12-23T00:00:00Z' }, now), true);
  assert.equal(outOfTime({ status: 'open', dueAt: '2026-12-25T00:00:00Z' }, now), false);
  assert.equal(outOfTime({ status: 'open' }, now), false);
  assert.equal(outOfTime({ status: 'done', dueAt: '2026-12-23T00:00:00Z' }, now), false);
});

test('a state reads on a line with what came of it', () => {
  assert.equal(stateLine('failed', 'The provider was down'), "didn't work out: The provider was down");
  assert.equal(stateLine('open'), 'open');
});

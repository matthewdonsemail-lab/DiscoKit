import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repeats, sameOpening, repeatedLines } from './repeat.ts';

test('a line that says the same thing again is caught, with the words it shares', () => {
  const said = ['the file is in the folder and nobody has read it'];
  const again = repeats('the file is in the folder, still uncommitted', said);
  assert.equal(again.length, 1);
  assert.ok(again[0].phrase.split(' ').length >= 4);
  assert.equal(again[0].said, said[0]);
});

test('a line that says something new is not', () => {
  assert.deepEqual(repeats('the buyer named the number himself', ['the file is in the folder and nobody has read it']), []);
});

test('short lines and stop words alone do not count as a repeat', () => {
  assert.deepEqual(repeats('and then it was', ['and then it was']), []);
});

test('the same opening words are caught', () => {
  assert.equal(sameOpening('says who exactly', ['says who, comrade'], 2), 'says who');
  assert.equal(sameOpening('out of what total', ['says who, comrade']), null);
});

test('the round in one number', () => {
  assert.equal(repeatedLines(['the file is in the folder', 'the file is in the folder again']), 1);
  assert.equal(repeatedLines(['one thing entirely', 'another matter altogether']), 0);
});

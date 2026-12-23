import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { allowanceOf, maySpeakAgain, mostLines } from './allowance.ts';

describe('allowance', () => {
  it('gives a higher voice more room, and never nothing', () => {
    assert.ok(allowanceOf(1) < allowanceOf(5));
    assert.equal(allowanceOf(0), allowanceOf(1));
    assert.equal(allowanceOf(9), allowanceOf(5));
  });
  it('reads the top of a shape as its most lines', () => {
    assert.equal(mostLines('4 to 7'), 7);
    assert.equal(mostLines('1'), 1);
  });
  it('lets only a strong voice come back, once, while the round is short', () => {
    assert.equal(maySpeakAgain({ level: 5, spoken: 1, round: 3, most: 7 }), true);
    assert.equal(maySpeakAgain({ level: 2, spoken: 1, round: 3, most: 7 }), false);
    assert.equal(maySpeakAgain({ level: 5, spoken: 2, round: 3, most: 7 }), false);
    assert.equal(maySpeakAgain({ level: 5, spoken: 1, round: 7, most: 7 }), false);
  });
});

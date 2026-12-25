import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import reducer, { game, type ToolCall } from './gameSlice.ts';

const step = (id: string, result?: string): ToolCall => ({ id, name: 'bash', what: id, doing: id, result });
const who = { id: 'logic', name: 'Logic', cls: 'int' };
type State = ReturnType<typeof reducer>;
const play = (...actions: Parameters<typeof reducer>[1][]) => actions.reduce<State>((s, a) => reducer(s, a), reducer(undefined, { type: 'start' }));
const kinds = (s: State) => s.lines.map((l) => l.kind);

describe('what you say while they work', () => {
  it('goes under the steps already done, and over what is still going', () => {
    const s = play(game.turnStarted(), game.addLine({ line: { kind: 'you', text: 'first' } }),
      game.thinkToolCall(step('a', 'x')), game.thinkToolCall(step('b', 'y')), game.thinkToolCall(step('c')), game.steered('no, the other one'));
    assert.deepEqual(kinds(s), ['you', 'context', 'you']);
    assert.deepEqual((s.lines[1] as { calls: ToolCall[] }).calls.map((c) => c.id), ['a', 'b']);
    assert.deepEqual(s.think!.tools.map((c) => c.id), ['c']);
  });

  it('splits them again each time, and never shows a step twice', () => {
    const s = play(game.turnStarted(), game.thinkToolCall(step('a', 'x')), game.steered('one'), game.steered('two'), game.thinkToolCall(step('b', 'y')), game.steered('three'));
    assert.deepEqual(kinds(s), ['context', 'you', 'you', 'context', 'you']);
    assert.deepEqual(s.think!.tools, []);
  });

  it('leaves the steps the plan already shows where they are', () => {
    const s = play(game.turnStarted(), game.thinkToolCall(step('a', 'x')), game.thinkPlanned(), game.steered('go on'));
    assert.deepEqual(kinds(s), ['you']);
    assert.equal(s.think!.planned, s.think!.tools.length);
  });

  it('does the same for what the voices went off to do', () => {
    const s = play(game.turnStarted(), game.jobStarted({ ...step('a', 'x'), who }), game.jobStarted({ ...step('b'), who }), game.steered('and this'), game.turnEnded());
    assert.deepEqual(kinds(s), ['jobs', 'you', 'jobs']);
  });
});

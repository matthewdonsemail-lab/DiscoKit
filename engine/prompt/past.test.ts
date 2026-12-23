import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voicePast, pastForPrompt } from './past.ts';
import type { TranscriptEntry } from '../game/turn/transcript.ts';

const entry = (at: string, turn: number, who: string, text: string): TranscriptEntry => ({ at, thread: 1, turn, seq: 0, who, id: null, check: null, text });

test('a voice gets its own last lines, the round so far, and the recent past, each with its date', () => {
  const entries = [
    entry('2026-12-23T09:00:00.000Z', 1, 'Logic', 'The file is uncommitted.'),
    entry('2026-12-23T09:01:00.000Z', 1, 'Empathy', 'He is tired.'),
    entry('2026-12-23T10:00:00.000Z', 2, 'Empathy', 'Ask him plainly.'),
    entry('2026-12-23T10:01:00.000Z', 2, 'Volition', 'Which branch?'),
  ];
  const [empathy] = voicePast(entries, ['Empathy'], 2);
  assert.deepEqual(empathy.own, ['Empathy (2026-12-23): He is tired.'], 'its own earlier line, dated');
  assert.deepEqual(empathy.round, ['Volition (2026-12-23): Which branch?'], 'the others in this round, not itself');
  assert.equal(empathy.past.length, 2, 'the history before this round');
  const text = pastForPrompt([empathy]);
  assert.match(text, /PRESENT TENSE/);
  assert.match(text, /Volition \(2026-12-23\): Which branch\?/);
});

test('nothing said yet gives nothing to read', () => {
  assert.equal(pastForPrompt(voicePast([], ['Logic'], 1)), '');
});

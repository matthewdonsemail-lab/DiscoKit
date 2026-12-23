import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendTranscript, readTranscript, transcriptFile } from './transcript.ts';

test('each line is appended to its own dialogue as it is made, and read back oldest first', () => {
  const repo = mkdtempSync(join(tmpdir(), 'discokit-transcript-'));
  try {
    const at = '2026-12-23T09:00:00.000Z';
    appendTranscript(repo, { at, thread: 6, turn: 2, seq: 10, who: 'Logic', id: 'logic', check: null, text: 'First.' });
    appendTranscript(repo, { at, thread: 6, turn: 2, seq: 11, who: 'Empathy', id: 'empathy', check: null, text: 'Second.', repeats: ['first'] });
    appendTranscript(repo, { at, thread: 7, turn: 1, seq: 0, who: 'Volition', id: 'volition', check: null, text: 'Elsewhere.' });
    const six = readTranscript(repo, 6);
    assert.deepEqual(six.map((e) => e.text), ['First.', 'Second.']);
    assert.deepEqual(six[1].repeats, ['first']);
    assert.equal(six[1].turn, 2);
    assert.equal(readTranscript(repo, 7).length, 1, 'a dialogue only holds its own lines');
    assert.equal(readFileSync(transcriptFile(repo, 6), 'utf8').trim().split('\n').length, 2, 'one entry a line');
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test('a dialogue with nothing in it yet reads as empty, not as an error', () => {
  const repo = mkdtempSync(join(tmpdir(), 'discokit-transcript-'));
  try {
    assert.deepEqual(readTranscript(repo, 99), []);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

// The task list in life.db: added, read back, claimed, closed, and handed out as jobs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { openLifeDb } from '../game/store/schema.ts';
import { addTask, dueTasks, finishTask, getTask, jobText, listTasks, releaseTask, taskLine } from './index.ts';
import { markTask, readJournal } from '../game/store/journal.ts';

const fresh = () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'tasks-'));
  const db = openLifeDb(dir);
  return { db, close: () => { db.close(); rmSync(dir, { recursive: true, force: true }); } };
};

test('a task is added, read back and kept', () => {
  const { db, close } = fresh();
  try {
    const t = addTask(db, { title: 'Send the report', detail: 'to FurqanR', dueAt: '2026-12-23T18:00:00+07:00', voice: 'Logic' });
    assert.equal(t.id, 1);
    assert.equal(t.status, 'open');
    assert.equal(getTask(db, 1)!.title, 'Send the report');
    assert.match(taskLine(t), /^#1 \[Logic\] \(due /);
    assert.equal(listTasks(db, { status: 'open' }).length, 1);
    assert.equal(listTasks(db, { status: 'done' }).length, 0);
  } finally { close(); }
});

test('the ones due come first, and not the ones that are not yet', () => {
  const { db, close } = fresh();
  try {
    addTask(db, { title: 'later', dueAt: '2027-01-01T00:00:00.000Z' });
    addTask(db, { title: 'now', dueAt: '2026-12-23T00:00:00.000Z' });
    addTask(db, { title: 'whenever' });
    assert.equal(listTasks(db, { status: 'open' })[0]!.title, 'now');
    const due = dueTasks(db, ['Logic', 'Empathy'], new Date('2026-12-23T12:00:00.000Z'));
    const titles = [...due.values()].map((t) => t.title);
    assert.ok(titles.includes('now'));
    assert.ok(titles.includes('whenever'));
    assert.ok(!titles.includes('later'));
    // Claimed, so not handed out twice.
    assert.equal(dueTasks(db, ['Logic', 'Empathy'], new Date('2026-12-23T12:00:00.000Z')).size, 0);
  } finally { close(); }
});

test('a task meant for one voice goes to it, and one voice never takes two', () => {
  const { db, close } = fresh();
  try {
    addTask(db, { title: 'for Empathy', voice: 'Empathy' });
    addTask(db, { title: 'free one' });
    addTask(db, { title: 'free two' });
    const due = dueTasks(db, ['Empathy', 'Logic'], new Date('2026-12-23T12:00:00.000Z'));
    assert.equal(due.get('Empathy')!.title, 'for Empathy');
    assert.equal(due.size, 2);
    assert.match(jobText(due.get('Empathy')!), /^Task #1 on your list.*: for Empathy/);
  } finally { close(); }
});

test('finished with what came of it, or put back if it was not', () => {
  const { db, close } = fresh();
  try {
    const t = addTask(db, { title: 'x' });
    dueTasks(db, ['Logic']);
    releaseTask(db, t.id);
    assert.equal(getTask(db, t.id)!.status, 'open');
    dueTasks(db, ['Logic']);
    const done = finishTask(db, t.id, 'sent it')!;
    assert.equal(done.status, 'done');
    assert.equal(done.result, 'sent it');
    assert.ok(done.doneAt);
    assert.equal(finishTask(db, t.id, 'no', false)!.status, 'failed');
  } finally { close(); }
});

test('the journal shows the list with its context, and marks it done and back', () => {
  const { db, close } = fresh();
  try {
    addTask(db, { title: 'Send the report', detail: 'to FurqanR, 1500', dueAt: '2026-12-23T18:00:00+07:00', voice: 'Logic' });
    const j = readJournal(db, 1);
    const t = j.tasks.find((x) => x.key === 'task:1')!;
    assert.equal(t.title, 'Send the report');
    assert.equal(t.text, 'to FurqanR, 1500');
    assert.equal(t.dueAt, '2026-12-23T18:00:00+07:00');
    assert.equal(t.voice, 'Logic');
    assert.equal(t.doneAt, null);
    markTask(db, 'task:1', true);
    assert.equal(getTask(db, 1)!.status, 'done');
    assert.ok(readJournal(db, 1).tasks.find((x) => x.key === 'task:1')!.doneAt);
    markTask(db, 'task:1', false);
    assert.equal(getTask(db, 1)!.status, 'open');
    assert.equal(readJournal(db, 1).tasks.find((x) => x.key === 'task:1')!.doneAt, null);
  } finally { close(); }
});

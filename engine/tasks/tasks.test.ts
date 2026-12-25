// The task list in life.db: added, read back, claimed, closed, and handed out as jobs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { openLifeDb } from '../game/store/schema.ts';
import { addTask, dueTasks, expireOverdue, finishTask, getTask, jobText, listTasks, noteTask, outcomeOf, releaseTask, taskLine, transitionTask } from './index.ts';
import { closeEntry, findEntry, listEntries, wholeList } from './whole.ts';
import { tasksForPlan } from '../prompt/tasks.ts';
import { taskOf } from '../game/journal.ts';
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
    // A closed one is reopened before it's judged again: done does not flip straight to failed.
    assert.equal(finishTask(db, t.id, 'no', false), null);
    transitionTask(db, t.id, 'open');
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

// Two threads' worth of turns, each plan naming a task, and one row on the list.
function lived() {
  const f = fresh();
  f.db.prepare("insert into threads (id, startedAt, options) values (1, '2026-12-20T00:00:00Z', '[]')").run();
  for (let i = 0; i < 12; i++) {
    f.db.prepare("insert into turns (threadId, seq, who, text, at, plan) values (1, ?, 'You', ?, ?, ?)")
      .run(i, `thing ${i}`, `2026-12-20T00:${String(i).padStart(2, '0')}:00Z`, `WHAT WOULD HELP: do it, number ${i}\n\nTHE TASK: Paint shed ${i}`);
  }
  addTask(f.db, { title: 'Send the report', voice: 'Logic', at: '2026-12-21T00:00:00Z' });
  return f;
}

test('the voices read every task the journal shows, not only the rows on the list', () => {
  const { db, close } = lived();
  try {
    assert.deepEqual(wholeList(db).map((t) => t.key), readJournal(db, 1).tasks.map((t) => t.key));
    const { list, open } = listEntries(db);
    assert.equal(open, 13);
    assert.equal(list.length, 13);
    const said = tasksForPlan(wholeList(db));
    assert.match(said, /^HIS TASKS: 13 still in play/);
    assert.match(said, /\[#1\] Send the report/);
    for (let i = 0; i < 12; i++) assert.match(said, new RegExp(`\\[J1\\.${i}\\] Paint shed ${i} `));
  } finally { close(); }
});

test('a journal task is found by its id, and ticked off for good', () => {
  const { db, close } = lived();
  try {
    assert.equal(findEntry(db, 'J1.1')!.title, 'Paint shed 1');
    assert.equal(findEntry(db, '[J1.10]')!.title, 'Paint shed 10');
    assert.equal(findEntry(db, 1)!.title, 'Send the report');
    assert.equal(findEntry(db, 1.1), null); // J1.1 or J1.10: not guessed at
    closeEntry(db, findEntry(db, 'J1.10')!);
    assert.equal(listEntries(db).open, 12);
    assert.deepEqual(listEntries(db, { status: 'done' }).list.map((t) => t.key), ['1.10']);
    const after = tasksForPlan(wholeList(db));
    assert.doesNotMatch(after.split('Ended:')[0]!, /Paint shed 10/, 'not work any more');
    assert.match(after.split('Ended:')[1] ?? '', /Paint shed 10/, 'but still his memory of it');
  } finally { close(); }
});

test('a draft does not tick a task off, and it is not handed out again', () => {
  const { db, close } = fresh();
  try {
    assert.deepEqual(outcomeOf('- Wrote it. Draft: "hi"\n- TASK STILL OPEN: send it'), { finished: false, work: '- Wrote it. Draft: "hi"\n- Still to do: send it' });
    assert.deepEqual(outcomeOf('- Sent it.\nTASK DONE'), { finished: true, work: '- Sent it.' });
    assert.equal(outcomeOf('- Looked at the prices.').finished, false);
    const t = addTask(db, { title: 'Answer them', voice: 'Logic' });
    dueTasks(db, ['Logic']);
    noteTask(db, t.id, 'a draft');
    assert.equal(listEntries(db).open, 1);
    assert.equal(dueTasks(db, ['Logic']).size, 0);
  } finally { close(); }
});

test('"(none)" is no task', () => {
  for (const none of ['none', '(none)', '**none**', 'N/A', '- none.']) assert.equal(taskOf(`THE TASK: ${none}`), null, none);
  assert.equal(taskOf('WHAT WOULD HELP: none.\n\nTHE TASK: Paint the shed')!.text, 'Paint the shed');
});

test('an overdue task is stamped expired, once, and is not handed out', () => {
  const { db, close } = fresh();
  try {
    const t = addTask(db, { title: 'Old thing', dueAt: '2026-12-23T00:00:00.000Z' });
    const at = new Date('2026-12-24T00:00:00.000Z');
    assert.equal(expireOverdue(db, at), 1);
    const after = getTask(db, t.id)!;
    assert.equal(after.status, 'expired');
    assert.match(after.result ?? '', /Ran out of time/);
    assert.equal(expireOverdue(db, at), 0, 'already expired: not stamped twice');
    assert.equal(dueTasks(db, ['Logic'], at).size, 0, 'expired work is not handed to a voice');
    assert.equal(transitionTask(db, t.id, 'open')!.status, 'open', 'he can pick it up again');
  } finally { close(); }
});

test('a journal entry closed as failed stays failed, is still remembered, and can come back', () => {
  const { db, close } = fresh();
  try {
    const t = addTask(db, { title: 'Send it' });
    const key = findEntry(db, `#${t.id}`)!.key;
    markTask(db, key, 'failed', 'He had no money for it');
    assert.equal(getTask(db, t.id)!.status, 'failed');
    assert.equal(listEntries(db, { status: 'failed' }).list.length, 1);
    assert.equal(listEntries(db, { status: 'open' }).list.length, 0);
    assert.match(tasksForPlan(wholeList(db)), /didn't work out/, 'the context keeps it after it stops being work');
    markTask(db, key, 'open');
    assert.equal(getTask(db, t.id)!.status, 'open');
    assert.equal(listEntries(db, { status: 'open' }).list.length, 1);
  } finally { close(); }
});

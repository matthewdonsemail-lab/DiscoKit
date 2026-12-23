// The task graph in Relate (tasks.rl): the list as links, kept from life.db and read back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { openLifeDb } from '../game/store/schema.ts';
import { addTask, finishTask } from './index.ts';
import { graphQuery, readGraphTasks, rebuildTasks, syncTasks, taskGraphPath } from './graph.ts';

const fresh = () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'taskgraph-'));
  const db = openLifeDb(dir);
  return { db, dir, close: () => { db.close(); rmSync(dir, { recursive: true, force: true }); } };
};

test('the list is written to the graph and read back with its context', () => {
  const { db, dir, close } = fresh();
  try {
    addTask(db, { title: 'Answer iamvsevolod', detail: 'how to warm inboxes', dueAt: '2026-12-23T18:00:00+07:00', voice: 'Logic' });
    addTask(db, { title: 'Start outbound' });
    const tasks = syncTasks(db, dir);
    assert.ok(existsSync(taskGraphPath(dir)));
    assert.equal(tasks.length, 2);
    const first = tasks.find((t) => t.id === 1)!;
    assert.equal(first.title, 'Answer iamvsevolod');
    assert.equal(first.voice, 'Logic');
    assert.equal(first.dueAt, '2026-12-23T18:00:00+07:00');
    assert.equal(first.status, 'open');
    assert.deepEqual(readGraphTasks(dir).map((t) => t.id).sort(), [1, 2]);
  } finally { close(); }
});

test('who a task is for, and what came of it, are edges', () => {
  const { db, dir, close } = fresh();
  try {
    addTask(db, { title: 'Send the report', voice: 'Empathy' });
    syncTasks(db, dir);
    const forVoice = graphQuery(dir, 'MATCH (t:Task)-[:FOR]->(v:Voice) RETURN v.name AS name');
    assert.deepEqual(forVoice.rows.map((r) => r.name), ['Empathy']);
    finishTask(db, 1, 'sent it to FurqanR');
    syncTasks(db, dir);
    const cameTo = graphQuery(dir, 'MATCH (t:Task)-[:CAME_TO]->(o:Outcome) RETURN o.result AS result');
    assert.deepEqual(cameTo.rows.map((r) => r.result), ['sent it to FurqanR']);
    assert.equal(readGraphTasks(dir)[0]!.status, 'done');
  } finally { close(); }
});

test('a rebuild ends with the same graph as a sync', () => {
  const { db, dir, close } = fresh();
  try {
    addTask(db, { title: 'one', voice: 'Volition' });
    addTask(db, { title: 'two' });
    syncTasks(db, dir);
    addTask(db, { title: 'three', voice: 'Drama' });
    const rebuilt = rebuildTasks(db, dir);
    assert.deepEqual(rebuilt.map((t) => t.title), ['one', 'two', 'three']);
    assert.equal(graphQuery(dir, 'MATCH (t:Task) RETURN count(t) AS n').rows[0]!.n !== undefined, true);
    assert.deepEqual(readGraphTasks(dir).map((t) => t.title), ['one', 'two', 'three']);
  } finally { close(); }
});

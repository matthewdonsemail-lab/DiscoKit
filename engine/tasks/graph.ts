// The task list as a graph: every task a node in a Relate graph file (data/tasks.rl), with
// the voice it's for and what came of it as edges. life.db stays the record -- the graph is
// derived from it and can always be thrown away and rebuilt, the way log keeps its Relate
// graph beside log.db. The journal reads the list from here.
//
// Relate is embedded: one writer per file per process, no server. There is no close(), so
// the handle is kept for the life of the process and checkpoints write it to disk.
import { Database, type Connection, type ParamValue } from '@relate/relate';
import type { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { listTasks, type Task } from './index.ts';

const LIMIT = 200;

let held: { path: string; db: Database; conn: Connection } | null = null;
let lastSynced: string | null = null;

export function taskGraphPath(dataDir: string): string {
  return resolve(dataDir, 'tasks.rl');
}

function connection(path: string): Connection {
  if (held && held.path === path) return held.conn;
  mkdirSync(dirname(path), { recursive: true });
  const db = Database.open(path);
  held = { path, db, conn: db.connect() };
  return held.conn;
}

// A read (or write) on the task graph, for anything that wants the links themselves.
export function graphQuery(dataDir: string, cypher: string, params?: { [name: string]: ParamValue }) {
  return connection(taskGraphPath(dataDir)).query(cypher, params);
}

const val = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

// One task in the graph: its fields on the node, who it's for as an edge, what came of it as
// an edge to an Outcome. The edges are rewritten each time so they can never drift from it.
function upsert(c: Connection, t: Task): void {
  c.query(
    `MERGE (t:Task {id: $id}) ON CREATE SET t.at = $at
     SET t.title = $title, t.detail = $detail, t.dueAt = $dueAt, t.voice = $voice,
         t.status = $status, t.doneAt = $doneAt, t.result = $result`,
    { id: t.id, at: t.at, title: t.title, detail: t.detail, dueAt: t.dueAt, voice: t.voice, status: t.status, doneAt: t.doneAt, result: t.result },
  );
  c.query('MATCH (t:Task {id: $id})-[r:FOR]->() DELETE r', { id: t.id });
  if (t.voice) {
    c.query('MERGE (v:Voice {name: $name}) ON CREATE SET v.name = $name', { name: t.voice });
    c.query('MATCH (t:Task {id: $id}), (v:Voice {name: $name}) MERGE (t)-[:FOR]->(v)', { id: t.id, name: t.voice });
  }
  c.query('MATCH (t:Task {id: $id})-[r:CAME_TO]->() DELETE r', { id: t.id });
  if (t.result) {
    c.query('MERGE (o:Outcome {of: $id}) ON CREATE SET o.of = $id SET o.result = $result, o.at = $at', { id: t.id, result: t.result, at: t.doneAt ?? t.at });
    c.query('MATCH (t:Task {id: $id}), (o:Outcome {of: $id}) MERGE (t)-[:CAME_TO]->(o)', { id: t.id });
  }
}

// Every task in the graph, in the list's own order: soonest due first, then by id.
export function readGraphTasks(dataDir: string): Task[] {
  const r = connection(taskGraphPath(dataDir)).query(
    `MATCH (t:Task) RETURN t.id AS id, t.title AS title, t.detail AS detail, t.at AS at,
       t.dueAt AS dueAt, t.voice AS voice, t.status AS status, t.doneAt AS doneAt, t.result AS result`,
  );
  return r.rows
    .map((row): Task => ({
      id: Number(row.id),
      title: val(row.title) ?? '',
      detail: val(row.detail) ?? '',
      at: val(row.at) ?? '',
      dueAt: val(row.dueAt),
      voice: val(row.voice),
      status: (val(row.status) ?? 'open') as Task['status'],
      claimedAt: null,
      doneAt: val(row.doneAt),
      result: val(row.result),
    }))
    .sort((a, b) => (a.dueAt ?? a.at).localeCompare(b.dueAt ?? b.at) || a.id - b.id);
}

// Bring the graph up to life.db, and hand back the list as the graph holds it.
export function syncTasks(db: DatabaseSync, dataDir: string): Task[] {
  const c = connection(taskGraphPath(dataDir));
  const tasks = listTasks(db, { status: 'all', limit: LIMIT });
  const signature = JSON.stringify(tasks);
  if (signature === lastSynced) return readGraphTasks(dataDir);
  const keep = new Set(tasks.map((t) => t.id));
  const there = c.query('MATCH (t:Task) RETURN t.id AS id').rows.map((r) => Number(r.id));
  for (const id of there) {
    if (keep.has(id)) continue;
    c.query('MATCH (t:Task {id: $id}) DETACH DELETE t', { id });
    c.query('MATCH (o:Outcome {of: $id}) DETACH DELETE o', { id });
  }
  for (const t of tasks) upsert(c, t);
  held!.db.checkpoint();
  lastSynced = signature;
  return readGraphTasks(dataDir);
}

// Throw the graph away and build it again from life.db.
export function rebuildTasks(db: DatabaseSync, dataDir: string): Task[] {
  const c = connection(taskGraphPath(dataDir));
  c.query('MATCH (t:Task) DETACH DELETE t');
  c.query('MATCH (o:Outcome) DETACH DELETE o');
  c.query('MATCH (v:Voice) DETACH DELETE v');
  lastSynced = null;
  return syncTasks(db, dataDir);
}

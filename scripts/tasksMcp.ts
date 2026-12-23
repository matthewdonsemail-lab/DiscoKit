// The task list as an MCP server: the same life.db the game keeps (engine/tasks/), offered to
// the voices and to anything else on this machine that speaks MCP. Started by the game as the
// built-in "tasks" server (engine/tools/mcp.ts), so a voice can call mcp_call
// {server: "tasks", tool: "tasks_list"} and see what's to do and when.
//
//   node scripts/tasksMcp.ts
import { resolve } from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { openLifeDb } from '../engine/game/store/schema.ts';
import { addTask, claimTask, finishTask, getTask, listTasks, taskLine, type TaskStatus } from '../engine/tasks/index.ts';

const db = openLifeDb(resolve(import.meta.dirname, '..', 'data'));
const open = () => db;

const text = (s: string) => ({ content: [{ type: 'text' as const, text: s }] });

const TOOLS = [
  {
    name: 'tasks_add',
    description: 'Put something on the task list. dueAt is an ISO time (2026-12-23T18:00:00+07:00); voice is the skill it is for, if any.',
    inputSchema: { type: 'object', properties: { title: { type: 'string' }, detail: { type: 'string' }, dueAt: { type: 'string' }, voice: { type: 'string' } }, required: ['title'] },
  },
  {
    name: 'tasks_list',
    description: 'The task list, soonest due first. status is open, claimed, done, failed or all. voice narrows it to one skill.',
    inputSchema: { type: 'object', properties: { status: { type: 'string' }, voice: { type: 'string' }, limit: { type: 'number' } } },
  },
  {
    name: 'tasks_get',
    description: 'One task by its id, with everything on it.',
    inputSchema: { type: 'object', properties: { id: { type: 'number' } }, required: ['id'] },
  },
  {
    name: 'tasks_claim',
    description: 'Take a task on: it stops being open and is marked as being worked on by voice.',
    inputSchema: { type: 'object', properties: { id: { type: 'number' }, voice: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'tasks_finish',
    description: 'Close a task with what came of it. ok false marks it failed instead of done.',
    inputSchema: { type: 'object', properties: { id: { type: 'number' }, result: { type: 'string' }, ok: { type: 'boolean' } }, required: ['id', 'result'] },
  },
];

const server = new Server({ name: 'tasks', version: '1.0.0' }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, (req) => {
  const { name, arguments: a = {} } = req.params;
  const arg = a as Record<string, unknown>;
  const db = open();
  if (name === 'tasks_add') {
    const t = addTask(db, { title: String(arg.title ?? ''), detail: arg.detail ? String(arg.detail) : '', dueAt: arg.dueAt ? String(arg.dueAt) : null, voice: arg.voice ? String(arg.voice) : null });
    return text(`Added ${taskLine(t)}`);
  }
  if (name === 'tasks_list') {
    const list = listTasks(db, { status: (arg.status as TaskStatus | 'all') ?? 'open', voice: arg.voice ? String(arg.voice) : undefined, limit: Number(arg.limit ?? 40) });
    return text(list.length ? list.map((t) => taskLine(t)).join('\n') : 'The list is empty.');
  }
  if (name === 'tasks_get') {
    const t = getTask(db, Number(arg.id));
    return text(t ? `${taskLine(t)}\nstatus: ${t.status}, made ${t.at}${t.claimedAt ? `, taken ${t.claimedAt}` : ''}${t.doneAt ? `, closed ${t.doneAt}` : ''}${t.result ? `\nresult: ${t.result}` : ''}` : `No task #${arg.id}.`);
  }
  if (name === 'tasks_claim') {
    const t = claimTask(db, Number(arg.id), arg.voice ? String(arg.voice) : null);
    return text(t ? `Claimed ${taskLine(t)}` : `Task #${arg.id} is not open.`);
  }
  if (name === 'tasks_finish') {
    const t = finishTask(db, Number(arg.id), String(arg.result ?? ''), arg.ok !== false);
    return text(t ? `Closed ${taskLine(t)}` : `No task #${arg.id}.`);
  }
  return { content: [{ type: 'text' as const, text: `No such tool: ${name}` }], isError: true };
});

await server.connect(new StdioServerTransport());

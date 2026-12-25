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
import { addTask, claimTask, finishTask, getTask, taskLine, transitionTask } from '../engine/tasks/index.ts';
import { changeEntry, findEntry, listEntries, rowOf } from '../engine/tasks/whole.ts';
import { STATES, asState, LABEL, type TaskState } from '../engine/tasks/state.ts';
import { entryLine } from '../engine/prompt/tasks.ts';

const db = openLifeDb(resolve(import.meta.dirname, '..', 'data'));
const open = () => db;

const text = (s: string) => ({ content: [{ type: 'text' as const, text: s }] });

const NO_SUCH = (id: unknown) => `No task ${String(id)}. Give the id as tasks_list has it, like J1.10 or #2.`;

const TOOLS = [
  {
    name: 'tasks_add',
    description: 'Put something on the task list. dueAt is an ISO time (2026-12-23T18:00:00+07:00); voice is the skill it is for, if any.',
    inputSchema: { type: 'object', properties: { title: { type: 'string' }, detail: { type: 'string' }, dueAt: { type: 'string' }, voice: { type: 'string' } }, required: ['title'] },
  },
  {
    name: 'tasks_list',
    description: 'Every task he has, newest first: the ones in his journal (J1.10) and the ones put on the list (#2). status is open (the default, started ones included), all, or one state by name: done, failed, expired, dropped, claimed. voice narrows it to one skill.',
    inputSchema: { type: 'object', properties: { status: { type: 'string' }, voice: { type: 'string' }, limit: { type: 'number' } } },
  },
  {
    name: 'tasks_get',
    description: 'One task by its id as tasks_list gives it ("J1.10" or "#2"), with everything on it.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'tasks_claim',
    description: 'Take a task on: it is marked as being worked on by voice. Only for the numbered ones (#2).',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, voice: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'tasks_finish',
    description: 'Close a task with what came of it, in the state it really ended in. Only done once all of it has really happened: a message is done when it is sent, not drafted. ok false (or state failed): it did not work out. state expired: its time ran out. state dropped: he is done with it.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, result: { type: 'string' }, ok: { type: 'boolean' }, state: { type: 'string', enum: STATES } }, required: ['id', 'result'] },
  },
  {
    name: 'tasks_reopen',
    description: 'Put a closed task back in play, as open, with why it is being picked up again.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, result: { type: 'string' } }, required: ['id'] },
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
    const { list, open } = listEntries(db, { status: String(arg.status ?? 'open'), voice: arg.voice ? String(arg.voice) : undefined });
    const most = Math.max(1, Number(arg.limit ?? 200) || 200);
    return text(`${open} open in all.${list.length > most ? ` The newest ${most} of these ${list.length}:` : ''}\n${list.slice(0, most).map(entryLine).join('\n') || 'None like that.'}`);
  }
  if (name === 'tasks_get') {
    const e = findEntry(db, arg.id);
    if (e && rowOf(e) == null) return text(`${entryLine(e)}\nstatus: ${e.doneAt ? `done ${e.doneAt}` : 'open'}\n${e.text}\nIt came from him saying: ${e.said.slice(0, 600)}`);
    const t = e && getTask(db, rowOf(e)!);
    return text(t ? `${taskLine(t)}\nstatus: ${t.status}, made ${t.at}${t.claimedAt ? `, taken ${t.claimedAt}` : ''}${t.doneAt ? `, closed ${t.doneAt}` : ''}${t.result ? `\nresult: ${t.result}` : ''}` : NO_SUCH(arg.id));
  }
  if (name === 'tasks_claim') {
    const e = findEntry(db, arg.id);
    if (!e) return text(NO_SUCH(arg.id));
    if (rowOf(e) == null) return text(`${entryLine(e)}\nNothing to claim on a journal task: do it, then tasks_finish.`);
    const t = claimTask(db, rowOf(e)!, arg.voice ? String(arg.voice) : null);
    return text(t ? `Claimed ${taskLine(t)}` : `Not open to claim: ${entryLine(e)}`);
  }
  if (name === 'tasks_finish') {
    const e = findEntry(db, arg.id);
    if (!e) return text(NO_SUCH(arg.id));
    const want: TaskState | null = arg.state ? (STATES.includes(String(arg.state) as TaskState) ? (String(arg.state) as TaskState) : null) : null;
    if (arg.state && !want) return text(`No such state: ${String(arg.state)}. One of ${STATES.join(', ')}.`);
    const to: TaskState = want ?? (arg.ok === false ? 'failed' : 'done');
    const result = String(arg.result ?? '');
    if (rowOf(e) != null) {
      const t = transitionTask(db, rowOf(e)!, to, result);
      return text(t ? `Now ${LABEL[asState(t.status, t.doneAt)]}: ${taskLine(t)}` : `Can't go from ${asState(e.status, e.doneAt)} to ${to}: ${entryLine(e)}`);
    }
    changeEntry(db, e, to, result);
    return text(`${LABEL[to]} in his journal: ${entryLine(findEntry(db, arg.id)!)}`);
  }
  if (name === 'tasks_reopen') {
    const e = findEntry(db, arg.id);
    if (!e) return text(NO_SUCH(arg.id));
    if (rowOf(e) != null) return text(`Reopened: ${taskLine(transitionTask(db, rowOf(e)!, 'open', arg.result ? String(arg.result) : undefined) ?? getTask(db, rowOf(e)!)!)}`);
    changeEntry(db, e, 'open');
    return text(`Back in play: ${entryLine(findEntry(db, arg.id)!)}`);
  }
  return { content: [{ type: 'text' as const, text: `No such tool: ${name}` }], isError: true };
});

await server.connect(new StdioServerTransport());

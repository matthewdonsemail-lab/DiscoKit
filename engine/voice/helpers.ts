// Small helpers for the voice: text normalising, the hidden helper-process runner, reading
// fields off JSON of unknown shape, errors' messages and statuses, and a skill's built-in voice.
import { execFile } from 'node:child_process';
import type { ExecFileOptions } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { BUILT_IN } from './constants.ts';

// A line's text with its whitespace collapsed: how lines are matched to clips.
export const norm = (t: unknown): string => String(t ?? '').replace(/\s+/g, ' ').trim();

// Every helper process (ffmpeg, pocket-tts) starts hidden: on Windows a console program
// otherwise flashes a black window on screen each time.
const runFile = promisify(execFile);
export const run = (cmd: string, args: string[], opts: ExecFileOptions = {}) => runFile(cmd, args, { windowsHide: true, ...opts });

// A JSON file's contents, of a shape still to be checked.
export const readJsonFile = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

// A field of a value that may be an object, else undefined.
export const prop = (v: unknown, key: string): unknown => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[key] : undefined);

// A value as a plain record, else an empty one.
export const asRecord = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

// A thrown value's message, as `${e.message}` would read it.
export const messageOf = (e: unknown): string => String(prop(e, 'message'));

// A thrown value's HTTP status, if it carries one.
export const statusOf = (e: unknown): unknown => prop(e, 'status');

// The URL the page plays a spoken line from.
export const lineUrl = (file: string): string => `/api/voice/${file}`;

// A skill's built-in Pocket voice: always the same one for the same skill.
export const builtInFor = (skill: string): string => BUILT_IN[[...skill].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % BUILT_IN.length]!;

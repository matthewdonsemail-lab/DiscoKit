// Before DiscoKit restarts on code it wrote itself: does that code hold up? The typechecks, the
// tests in package.json and loading the engine, side by side, each in a process of its own, so
// a change that would stop the game from coming back is found while it's still running.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type Checked = { ok: boolean; report: string; ms: number };
export type Job = { name: string; args: string[] };
type Ran = { ok: boolean; out: string };

const LONGEST = 180_000;
const TAIL = 3000;

export function harnessJobs(repo: string): Job[] {
  const tsc = 'node_modules/typescript/bin/tsc';
  const script = (JSON.parse(readFileSync(resolve(repo, 'package.json'), 'utf8')) as { scripts?: { test?: string } }).scripts?.test ?? '';
  const tests = script.split(/\s+/).filter((w) => w.endsWith('.test.ts'));
  return [
    { name: 'typecheck: the engine', args: [tsc, '-p', '.'] },
    { name: 'typecheck: the page', args: [tsc, '-p', 'web', '--noEmit'] },
    { name: 'typecheck: the older game', args: [tsc, '-p', 'discoelysiumgame'] },
    { name: 'the engine loads', args: ['--input-type=module', '-e', "await import('./engine/index.ts'); process.exit(0)"] },
    ...(tests.length ? [{ name: 'the tests', args: ['--test', ...tests] }] : []),
  ];
}

// The game's own process has settings meant for Next: these run as they would from a terminal.
function plainEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(NODE_OPTIONS|NODE_ENV|NODE_TEST_CONTEXT|TURBOPACK|PORT|_*NEXT_.*)$/.test(k)) delete env[k];
  return env;
}

const runNode = (repo: string, args: string[]): Promise<Ran> =>
  new Promise((ok) => {
    execFile(process.execPath, args, { cwd: repo, timeout: LONGEST, maxBuffer: 16 * 1024 * 1024, windowsHide: true, env: plainEnv() }, (err, stdout, stderr) =>
      ok({ ok: !err, out: `${stdout}${stderr}`.trim() || (err?.message ?? '') }));
  });

export async function checkHarness(repo: string, run: (repo: string, args: string[]) => Promise<Ran> = runNode, jobs = harnessJobs(repo)): Promise<Checked> {
  const from = Date.now();
  const ran = await Promise.all(jobs.map(async (j) => ({ ...j, ...(await run(repo, j.args)) })));
  const failed = ran.filter((r) => !r.ok);
  return {
    ok: !failed.length,
    ms: Date.now() - from,
    report: failed.length ? failed.map((f) => `FAILED, ${f.name}:\n${f.out.slice(-TAIL)}`).join('\n\n') : `All ${ran.length} passed: ${ran.map((r) => r.name).join('; ')}.`,
  };
}

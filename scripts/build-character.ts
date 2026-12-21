// Builds the character page from the skill editor (skill-editor/, a submodule of
// github.com/quilliepie/disco-elysium-skill-editor, left untouched) with our changes
// (patches/skill-editor.patch: load your stats, save edits to the game, link back),
// into discoelysiumgame/character/, which the game serves at /character/.
//
//   npm run build:character
import { cpSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const repo = resolve(import.meta.dirname, '..');
const src = resolve(repo, 'skill-editor');
const work = resolve(repo, '.build/skill-editor');
const out = resolve(repo, 'discoelysiumgame/character');
const run = (cmd: string, args: string[], cwd: string) => execFileSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });

if (!existsSync(resolve(src, 'package.json'))) run('git', ['submodule', 'update', '--init', 'skill-editor'], repo);
// A fresh copy of the editor's source each time; its node_modules are kept between builds.
mkdirSync(work, { recursive: true });
for (const p of ['src', 'public', '.next', 'out']) rmSync(resolve(work, p), { recursive: true, force: true });
cpSync(src, work, { recursive: true, filter: (p) => !/[\\/](\.git|node_modules|\.next|out)([\\/]|$)/.test(p.slice(src.length)) });
// From the repo root: .build/ sits inside this repo, so git applies paths from its top.
run('git', ['apply', '--whitespace=nowarn', '--directory=.build/skill-editor', 'patches/skill-editor.patch'], repo);
if (!existsSync(resolve(work, 'node_modules'))) run('npm', ['ci', '--no-audit', '--no-fund'], work);
run('npx', ['next', 'build'], work);
rmSync(out, { recursive: true, force: true });
cpSync(resolve(work, 'out'), out, { recursive: true });
console.log(`[character] built into ${out}`);

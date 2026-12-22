// The site on Cloudflare Pages (discokit.pages.dev): the real web app, exported as static files,
// plus the game art and data it reads (art re-encoded as WebP under the same names).
//   web (default, DISCOKIT_WEB=1): signed in with log, the real game, played in the browser on
//     the player's own SubQ key, reading their messages through log; Cloudflare Functions
//     (functions/) do the sign-in and relay. Not signed in, the demo.
//   demo (DISCOKIT_SITE=demo): only the demo, a made-up player's life.
// Writes site/, which CI deploys (with functions/).
//
//   node scripts/buildSite.ts
//
// Never copies anything personal: no life.db, no pairs.json (it quotes your messages), no
// .env.local; only the game's own art and thoughts.json.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';

const repo = resolve(import.meta.dirname, '..');
const web = resolve(repo, 'web');
const out = resolve(web, 'out');
const site = resolve(repo, 'site');
const URL = process.env.DISCOKIT_URL ?? 'https://discokit.pages.dev';
const MODE = process.env.DISCOKIT_SITE === 'demo' ? 'demo' : 'web';

type Sharp = (input: string) => { webp(o: { quality: number; alphaQuality?: number }): { toFile(path: string): Promise<unknown> }; resize(o: { width: number; withoutEnlargement: boolean }): { webp(o: { quality: number; alphaQuality?: number }): { toFile(path: string): Promise<unknown> } } };
const sharp = createRequire(resolve(web, 'package.json'))('sharp') as Sharp;

// 1. The static export.
rmSync(out, { recursive: true, force: true });
execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: web, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...(MODE === 'web' ? { DISCOKIT_WEB: '1' } : { DISCOKIT_DEMO: '1' }), DISCOKIT_URL: URL } });

// 2. Into site/, fresh.
rmSync(site, { recursive: true, force: true });
cpSync(out, site, { recursive: true });

// 3. The game art the app reads from /assets/..., images re-encoded as WebP under their own names.
const IMAGE = new Set(['.png', '.jpg', '.jpeg']);
let bytes = 0, files = 0;
async function copy(from: string, to: string, { maxWidth = 1200, only }: { maxWidth?: number; only?: (name: string) => boolean } = {}) {
  for (const name of readdirSync(from)) {
    const src = join(from, name), dst = join(to, name);
    if (statSync(src).isDirectory()) { await copy(src, dst, { maxWidth, only }); continue; }
    if (only && !only(name)) continue;
    mkdirSync(dirname(dst), { recursive: true });
    if (IMAGE.has(extname(name).toLowerCase())) await sharp(src).resize({ width: maxWidth, withoutEnlargement: true }).webp({ quality: 78, alphaQuality: 90 }).toFile(dst);
    else cpSync(src, dst);
    bytes += statSync(dst).size;
    files++;
  }
}
const game = resolve(repo, 'discoelysiumgame');
await copy(join(game, 'skills'), join(site, 'assets/skills'), { maxWidth: 1080, only: (n) => n.endsWith('.png') || n === 'index.json' });
await copy(join(game, 'images'), join(site, 'assets/images'), { maxWidth: 1920 });
await copy(resolve(repo, 'skill-editor/src/content'), join(site, 'assets/editor'), { maxWidth: 1200 });
// The Thought Cabinet: the game's thoughts and their pictures (never pairs.json: it quotes your messages).
if (existsSync(join(game, 'data/thoughts.json'))) {
  await copy(join(game, 'data'), join(site, 'assets/data'), { maxWidth: 800, only: (n) => n === 'thoughts.json' || IMAGE.has(extname(n).toLowerCase()) });
} else console.warn('discoelysiumgame/data/thoughts.json is missing: the demo cabinet will be empty');
// What the browser's engine reads (web/src/lib/web/engine.ts): who each skill is, every line
// each skill speaks in the game (data/disco-api/disco.db), and the game's own timing.
{
  const { loadCast, loadBeats } = await import('../engine/cast/index.ts');
  const skillsList = JSON.parse(readFileSync(join(game, 'skills/index.json'), 'utf8')) as { id: string; name: string; attribute: 'Intellect' | 'Psyche' | 'Physique' | 'Motorics'; tagline: string; coolFor: string; description: string; portrait: string }[];
  const gameDb = resolve(repo, 'data/disco-api/disco.db');
  const cast = loadCast(gameDb, skillsList);
  const lines = Object.fromEntries([...cast].map(([id, c]) => [id, c.lines.map((l) => [l.text, l.conversation])]));
  mkdirSync(join(site, 'assets/data'), { recursive: true });
  writeFileSync(join(site, 'assets/data/cast.json'), JSON.stringify(lines));
  writeFileSync(join(site, 'assets/data/beats.json'), JSON.stringify(loadBeats(gameDb, skillsList)));
  // The game's script: whole scenes, exchanges and every conversation. site/ is in a public
  // repo, so it's left out unless asked for (DISCOKIT_SCRIPT=1); turns go on without it.
  if (process.env.DISCOKIT_SCRIPT === '1') {
  // The exchanges each turn shape was read from (engine/constants/shapes.ts).
  const { loadBits } = await import('../engine/cast/bits.ts');
  writeFileSync(join(site, 'assets/data/bits.json'), JSON.stringify(loadBits(gameDb)));
  // The game's scenes, for how a moment unfolds: up to six per conversation, the ones with
  // choices and more skills first, to keep the download light.
  const { loadScenes } = await import('../engine/cast/scenes.ts');
  const perConv = new Map<string, ReturnType<typeof loadScenes>>();
  for (const s of loadScenes(gameDb, skillsList)) (perConv.get(s.title) ?? perConv.set(s.title, []).get(s.title)!).push(s);
  const rank = (s: ReturnType<typeof loadScenes>[number]) => (s.lines.some((l) => l.choices) ? 10 : 0) + s.lines.filter((l) => l.role === 'skill').length;
  const kept = [...perConv.values()].flatMap((list) => list.sort((a, b) => rank(b) - rank(a)).slice(0, 6));
  writeFileSync(join(site, 'assets/data/scenes.json'), JSON.stringify(kept));
  // The runs of skills talking to each other (engine/cast/runs.ts).
  const { loadRuns } = await import('../engine/cast/runs.ts');
  writeFileSync(join(site, 'assets/data/runs.json'), JSON.stringify(loadRuns(gameDb, skillsList)));
  // Every conversation, whole and raw, one file each (a scene's own, and the ones it leads
  // to): the browser fetches only the ones a turn needs.
  const { conversationText } = await import('../engine/cast/conversation.ts');
  const { DatabaseSync } = await import('node:sqlite');
  const gdb = new DatabaseSync(gameDb, { readOnly: true });
  const allConvs = (gdb.prepare('select id from dialogues').all() as { id: number }[]).map((r) => r.id);
  gdb.close();
  mkdirSync(join(site, 'assets/data/conversations'), { recursive: true });
  for (const conv of allConvs) writeFileSync(join(site, `assets/data/conversations/${conv}.txt`), conversationText(gameDb, conv));
  }
  cpSync(resolve(repo, 'data/skillCards.json'), join(site, 'assets/data/skillCards.json'));
}

for (const leak of ['pairs.json', 'thoughts-discovered.json']) if (existsSync(join(site, 'assets/data', leak))) throw new Error(`${leak} must never be published`);

// The sound effects the game plays (named in web/src/lib/audio.ts), as MP3 under their .wav
// names (browsers decode by what's inside): about a tenth the size.
const sfxDir = resolve(repo, 'sfx/Sound Effects');
if (existsSync(sfxDir)) {
  const audio = readFileSync(resolve(web, 'src/lib/audio.ts'), 'utf8');
  const have = readdirSync(sfxDir).filter((f) => f.endsWith('.wav')).map((f) => f.slice(0, -4));
  const used = new Set(have.filter((h) => audio.includes(`'${h}'`)));
  // Names the code builds from a stem and a number, like `soona-type-0${n}`.
  for (const m of audio.matchAll(/`([A-Za-z0-9_-]+-)\$\{/g)) for (const h of have) if (h.startsWith(m[1])) used.add(h);
  mkdirSync(join(site, 'assets/sfx'), { recursive: true });
  for (const name of used) {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(sfxDir, `${name}.wav`), '-codec:a', 'libmp3lame', '-b:a', '96k', '-f', 'mp3', join(site, 'assets/sfx', `${name}.wav`)]);
    bytes += statSync(join(site, 'assets/sfx', `${name}.wav`)).size;
    files++;
  }
} else console.warn('sfx/ is missing: the demo will be silent');

// The logo as the page shows it (the PNG is 3 MB), as WebP under the same name.
await sharp(resolve(web, 'public/brand/discokit.png')).resize({ width: 1500, withoutEnlargement: true }).webp({ quality: 85, alphaQuality: 90 }).toFile(join(site, 'brand/discokit.png'));

// The stylesheets point the background texture at Next's optimizer, which a static site
// hasn't got: the file itself instead (already WebP).
const css = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? css(p) : n.endsWith('.css') ? [p] : []; });
for (const file of css(join(site, '_next'))) {
  const text = readFileSync(file, 'utf8');
  const fixed = text.replace(/\/_next\/image\?url=([^&"')]+)&w=\d+&q=\d+/g, (_, u: string) => decodeURIComponent(u));
  if (fixed !== text) writeFileSync(file, fixed);
}

// Cloudflare Pages: the export's pages without .html, and caching for the art.
writeFileSync(join(site, '_headers'), '/assets/*\n  Cache-Control: public, max-age=604800\n/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable\n');
let total = 0;
const walk = (d: string): void => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else total += statSync(p).size; } };
walk(site);
console.log(`site/ (${MODE}): ${files} art files (${(bytes / 1048576).toFixed(1)} MB), ${(total / 1048576).toFixed(1)} MB in all`);

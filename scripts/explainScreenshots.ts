/// <reference lib="dom" />
// The README screenshots, explained: each one gets the DiscoKit logo in a corner and a lower
// third in the game's own style (Geologica spaced capitals over a Spectral headline, the
// red of a red check), saying what you're looking at. The originals are left as they are.
//
//   node scripts/explainScreenshots.ts
//
// Reads docs/screenshots/*, writes docs/screenshots/explained/*.jpg. Uses playwright-core
// (set PLAYWRIGHT_CORE to its folder) with the installed Chrome, like screenshots.ts.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

interface Page {
  setContent(html: string, opts: { waitUntil: 'networkidle' | 'load' }): Promise<unknown>;
  evaluate<R>(fn: () => R): Promise<Awaited<R>>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  screenshot(opts: { path: string; type: 'jpeg'; quality: number }): Promise<unknown>;
}
interface Browser {
  newPage(opts: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<Page>;
  close(): Promise<void>;
}
interface Playwright {
  chromium: { launch(opts: { executablePath: string; headless: boolean }): Promise<Browser> };
}

type Corner = 'top-left' | 'top-right';

// What each screenshot shows, as its lower third.
interface Shot {
  file: string;
  label: string;
  title: string;
  body: string;
  logo: Corner;
  // A narrow crop: the lower third and the logo go in a band under the image, so they hide
  // nothing, and it's rendered at twice the size.
  below?: boolean;
}

const SHOTS: Shot[] = [
  { file: 'game.jpg', logo: 'top-left', label: 'DiscoKit', title: 'The 24 skills read your life and talk back', body: 'Say something, and the skills that fit step forward. They answer from your real messages, each in its own voice.' },
  { file: 'voices.jpg', logo: 'top-right', below: true, label: 'The voices', title: 'Every skill rolls a passive check', body: 'A pass lands. A failure is confidently wrong, the way the game does it, and another skill may call it out.' },
  { file: 'plan.png', logo: 'top-right', below: true, label: 'Think, then write', title: 'It works out what’s true first', body: 'A plain pass finds what you’re really asking, the facts in your messages, and one thing that would help. Then the skills perform it.' },
  { file: 'lookups.png', logo: 'top-right', below: true, label: 'Real tools', title: 'It looks things up before it speaks', body: 'It searches your messages, reads pages and runs commands on your machine. Every call is shown in plain words.' },
  { file: 'timing.png', logo: 'top-right', below: true, label: 'The trace', title: 'Where every second went', body: 'The local model, each thinking round and lookup, writing the lines, and each voice as it became ready.' },
  { file: 'thinking.jpg', logo: 'top-left', label: 'While it runs', title: 'Who stepped forward, and what it’s doing now', body: 'The painting shifts to the speakers. The meter shows how much context goes to SubQ, and how far it is from compaction.' },
  { file: 'options.png', logo: 'top-right', below: true, label: 'Your move', title: 'Plain lines, white checks and red checks', body: 'Pick what to say, or roll 2d6 plus your skill. A white check can be tried again later; a red check is one shot.' },
  { file: 'character.jpg', logo: 'top-right', label: 'Your character', title: 'Skill levels read from how you actually talk', body: 'Four attributes, 24 skills. Turn any skill up or down to set how often it speaks.' },
  { file: 'cabinet.jpg', logo: 'top-right', label: 'The Thought Cabinet', title: 'Ideas that take hold of you', body: 'Thoughts found in your messages. Research one and, while it internalizes, it colours what the skills say.' },
  { file: 'settings.jpg', logo: 'top-right', label: 'Settings', title: 'Sound, the room, and a fresh start', body: 'Volume, ambience and effects, and restarting the thread. Every thread stays in life.db.' },
];

const repo = resolve(import.meta.dirname, '..');
const IN = resolve(repo, 'docs/screenshots');
const OUT = resolve(IN, 'explained');
const LOGO = resolve(repo, 'DiscoKitLogo.png');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const require = createRequire(import.meta.url);
const pw: Playwright = require(process.env.PLAYWRIGHT_CORE ?? resolve(repo, '../listeningkit-frontend/node_modules/playwright-core'));

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const dataUrl = (file: string, type: string) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const logo = dataUrl(LOGO, 'image/png');

function page(shot: Shot): string {
  const type = shot.file.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return `<!doctype html><html><head>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Geologica:wght@500;600&family=Spectral:ital,wght@0,400;0,600;1,400&display=block" rel="stylesheet">
<style>
  html, body { margin: 0; background: #0b0a09; }
  .frame { position: relative; display: inline-block; line-height: 0; }
  .frame > img.shot { display: block; }
  /* Sizes follow the image's width (--w), so a narrow crop and a full frame read alike. */
  .logo { position: absolute; top: calc(var(--w) * 0.025); width: calc(var(--w) * var(--logo)); filter: drop-shadow(0 6px 18px rgba(0,0,0,.7)); }
  .logo.top-left { left: calc(var(--w) * 0.025); }
  .logo.top-right { right: calc(var(--w) * 0.025); }
  .third { position: absolute; left: 0; right: 0; bottom: 0; line-height: 1.25;
    padding: calc(var(--w) * 0.09) calc(var(--w) * 0.04) calc(var(--w) * 0.035);
    background: linear-gradient(to top, rgba(10,9,8,.97) 0%, rgba(10,9,8,.93) 55%, rgba(10,9,8,0) 100%); }
  .bar { display: flex; align-items: stretch; gap: calc(var(--w) * 0.018); max-width: calc(var(--w) * 0.86); }
  .rule { flex: none; width: calc(var(--w) * 0.006); background: #d8431c; }
  .label { font-family: Geologica, sans-serif; font-weight: 600; text-transform: uppercase; color: #d8431c;
    letter-spacing: .18em; font-size: calc(var(--w) * var(--s) * 0.017); }
  .title { font-family: Spectral, serif; font-weight: 600; color: #f1ece1; text-transform: uppercase; letter-spacing: .02em;
    font-size: calc(var(--w) * var(--s) * 0.028); margin: calc(var(--w) * 0.005) 0; }
  .body { font-family: Spectral, serif; font-style: italic; color: #b9b1a2; font-size: calc(var(--w) * var(--s) * 0.019); }
  /* A small crop: the lower third sits in a band under the image, so it hides nothing. */
  .below .third { position: static; background: #0d0c0b; border-top: 1px solid #2a2622; padding: calc(var(--w) * 0.04) calc(var(--w) * 0.045) calc(var(--w) * 0.05); }
  .below .bar { max-width: none; }
  .below .band-logo { display: block; width: calc(var(--w) * 0.62); margin: 0 0 calc(var(--w) * 0.03) calc(var(--w) * -0.02); filter: drop-shadow(0 4px 12px rgba(0,0,0,.6)); }
</style></head><body>
<div class="frame${shot.below ? ' below' : ''}">
  <img class="shot" src="${dataUrl(resolve(IN, shot.file), type)}">
  ${shot.below ? '' : `<img class="logo ${shot.logo}" src="${logo}">`}
  <div class="third">${shot.below ? `<img class="band-logo" src="${logo}">` : ''}<div class="bar"><div class="rule"></div><div>
    <div class="label">${esc(shot.label)}</div>
    <div class="title">${esc(shot.title)}</div>
    <div class="body">${esc(shot.body)}</div>
  </div></div></div>
</div>
</body></html>`;
}

mkdirSync(OUT, { recursive: true });
const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true });
const pages = {
  full: await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1 }),
  narrow: await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 2 }),
};
for (const shot of SHOTS) {
  const p = shot.below ? pages.narrow : pages.full;
  await p.setContent(page(shot), { waitUntil: 'networkidle' });
  // Sized once the image has decoded: type and logo follow its width (--w). Narrow crops get
  // bigger type and a bigger logo, so they still read at a glance.
  const size = await p.evaluate(async () => {
    const img = document.querySelector<HTMLImageElement>('img.shot')!;
    await img.decode();
    const w = img.naturalWidth;
    const frame = document.querySelector<HTMLElement>('.frame')!;
    const narrow = w < 1200;
    frame.style.setProperty('--w', `${w}px`);
    frame.style.width = `${w}px`; // the band's text wraps inside the image's width
    frame.style.setProperty('--s', narrow ? '2.1' : '1.15');
    frame.style.setProperty('--logo', narrow ? '0.3' : '0.26');
    await document.fonts.ready;
    const box = frame.getBoundingClientRect();
    return { width: Math.round(box.width), height: Math.round(box.height) };
  });
  await p.setViewportSize(size);
  const out = resolve(OUT, shot.file.replace(/\.(png|jpg)$/, '.jpg'));
  await p.screenshot({ path: out, type: 'jpeg', quality: 90 });
  const scale = shot.below ? 2 : 1;
  console.log(`${shot.file} -> ${pathToFileURL(out).pathname.split('/').slice(-3).join('/')} (${size.width * scale}x${size.height * scale})`);
}
await browser.close();

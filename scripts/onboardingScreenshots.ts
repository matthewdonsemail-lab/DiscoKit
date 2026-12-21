/// <reference lib="dom" />
// Screenshots of the way in (the sign-in home, the three shots, the tour, ready) and of
// Settings › Environment, with the demo conversation behind them (scripts/demo.ts) and demo
// names in the settings, so nobody's real messages, names or handles end up in the repo.
// Also the Open Graph image (1200×630) from the sign-in home, for the web app and the site.
//
//   node scripts/onboardingScreenshots.ts      (the game running on http://localhost:3000)
//
// Uses playwright-core (set PLAYWRIGHT_CORE to its folder) with the installed Chrome.
// Writes docs/screenshots/onboarding/*.png, and the Open Graph image as a 1200×630 JPEG to
// web/src/app/opengraph-image.jpg, web/src/app/twitter-image.jpg and site/og.jpg.
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LINES, OPTIONS } from './demo.ts';

interface Page {
  goto(url: string): Promise<unknown>;
  reload(): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  addStyleTag(opts: { content: string }): Promise<unknown>;
  evaluate<R>(fn: () => R): Promise<Awaited<R>>;
  evaluate<R, A>(fn: (arg: A) => R, arg: A): Promise<Awaited<R>>;
  screenshot(opts: { path: string }): Promise<unknown>;
}
interface Browser {
  newPage(opts: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<Page>;
  close(): Promise<void>;
}
interface Playwright {
  chromium: { launch(opts: { executablePath: string; headless: boolean; args: string[] }): Promise<Browser> };
}
interface Action { type: string; payload?: unknown }
interface Store { dispatch(action: Action): unknown }
interface Fiber { return: Fiber | null; memoizedProps?: { store?: Store } | null }
declare global {
  interface Window { __dk?: Store }
}

const repo = resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const pw: Playwright = require(process.env.PLAYWRIGHT_CORE ?? resolve(repo, '../listeningkit-frontend/node_modules/playwright-core'));
const OUT = resolve(repo, 'docs/screenshots/onboarding');
const URL = process.env.DISCOKIT_URL ?? 'http://localhost:3000/';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync(OUT, { recursive: true });
mkdirSync(resolve(repo, 'site'), { recursive: true });

const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
await page.goto(URL);
// A first visit: the way in hasn't been seen.
await page.evaluate(() => localStorage.removeItem('discokitOnboarded'));
await page.reload();
await page.waitForTimeout(20000);
await page.addStyleTag({ content: 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important; }' });

// The page's Redux store, found from React's tree.
const dispatch = (action: Action) =>
  page.evaluate((a: Action) => {
    let store = window.__dk;
    if (!store) {
      for (const el of document.querySelectorAll('*')) {
        const k = Object.keys(el).find((x) => x.startsWith('__reactFiber'));
        if (!k) continue;
        for (let f = (el as unknown as Record<string, Fiber | null | undefined>)[k]; f && !store; f = f.return) if (f.memoizedProps?.store?.dispatch) store = f.memoizedProps.store;
        if (store) break;
      }
      window.__dk = store;
    }
    store!.dispatch(a);
  }, action);
const shot = async (name: string, path = resolve(OUT, `${name}.png`)) => {
  await page.screenshot({ path });
  console.log('wrote', path.replace(repo, '.'));
};

// The demo behind everything, and the sign-in as someone without log would see it.
await dispatch({ type: 'game/loaded', payload: { lines: LINES, options: OPTIONS } });
await dispatch({ type: 'game/setPortrait', payload: { id: 'volition', cls: 'psy' } });
await dispatch({ type: 'onboarding/setLog', payload: { mode: 'none', local: false, signedIn: false } });
await dispatch({ type: 'onboarding/show', payload: { step: 'signin', reason: 'first' } });
await page.waitForTimeout(5000);

// 1. The sign-in home.
await shot('home');

// 2. The Open Graph image: the same, at 1200×630.
await page.setViewportSize({ width: 1200, height: 630 });
await page.waitForTimeout(2500);
const ogPng = resolve(OUT, 'og.tmp.png');
await shot('og', ogPng);
// A light JPEG at exactly 1200×630, through sharp (from web/).
const sharp = createRequire(resolve(repo, 'web/package.json'))('sharp') as (file: string) => { resize(w: number, h: number): { jpeg(o: { quality: number; mozjpeg: boolean }): { toBuffer(): Promise<Buffer> } } };
const ogJpeg = await sharp(ogPng).resize(1200, 630).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
for (const f of ['web/src/app/opengraph-image.jpg', 'web/src/app/twitter-image.jpg', 'site/og.jpg']) writeFileSync(resolve(repo, f), ogJpeg);
rmSync(ogPng);
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(1500);

// 3. The three shots (the first), the tour (its first stop), ready.
await dispatch({ type: 'onboarding/show', payload: { step: 'shots' } });
await page.waitForTimeout(1800);
await shot('shots');
await dispatch({ type: 'onboarding/show', payload: { step: 'tour' } });
await page.waitForTimeout(1500);
await shot('tour');
await dispatch({ type: 'onboarding/show', payload: { step: 'ready' } });
await page.waitForTimeout(1500);
await shot('ready');

// 4. Settings › Environment, with demo names in place of yours (secrets only ever show as dots).
await dispatch({ type: 'onboarding/close' });
await dispatch({ type: 'game/openPanel', payload: 'settings' });
await page.waitForTimeout(2500);
await page.evaluate(() => {
  const demo: Record<string, string> = { 'Your name': 'Alex', 'Other names': 'alexander', 'Your handles': 'alexwrites, alex.k' };
  for (const row of document.querySelectorAll('.settings .row.env')) {
    const label = row.querySelector('.name')?.firstChild?.textContent?.trim() ?? '';
    const input = row.querySelector<HTMLInputElement>('input[type=text]');
    if (input && label in demo) input.value = demo[label];
  }
  const h = [...document.querySelectorAll('.settings h3')].find((x) => x.textContent?.startsWith('Environment'));
  h?.scrollIntoView({ block: 'start' });
  document.querySelector('.settings-screen')?.scrollBy(0, -20);
});
await page.waitForTimeout(800);
await shot('environment');

await browser.close();

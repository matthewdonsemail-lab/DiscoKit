/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// Screenshots of DiscoKit's UI for the README, with DEMO content: a made-up player and a
// made-up conversation are put on the page in place of the real thread, so nobody's real
// messages, people or pictures end up in the repo.
//
//   node scripts/screenshots.ts            (the game running on http://localhost:3000)
//
// Uses playwright-core (from a local install; set PLAYWRIGHT_CORE to its folder) with the
// installed Chrome. Writes docs/screenshots/*.png.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { LINES, OPTIONS, LOGIC, EMPATHY, ELECTRO, VOLITION } from './demo.ts';

// The parts of playwright-core this script uses.
interface Rect { x: number; y: number; width: number; height: number }
interface ScreenshotOptions { path?: string; clip?: Rect }
interface Page {
  goto(url: string): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  addStyleTag(opts: { content: string }): Promise<unknown>;
  evaluate<R>(fn: () => R): Promise<Awaited<R>>;
  evaluate<R, A>(fn: (arg: A) => R, arg: A): Promise<Awaited<R>>;
  screenshot(opts: ScreenshotOptions): Promise<unknown>;
  locator(selector: string): { screenshot(opts: ScreenshotOptions): Promise<unknown> };
}
interface Browser {
  newPage(opts: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<Page>;
  close(): Promise<void>;
}
interface Playwright {
  chromium: { launch(opts: { executablePath: string; headless: boolean; args: string[] }): Promise<Browser> };
}

// The page's Redux store and the bit of React's tree it's found through.
interface Action { type: string; payload?: unknown }
interface Store { dispatch(action: Action): unknown }
interface Fiber { return: Fiber | null; memoizedProps?: { store?: Store } | null }
declare global {
  interface Window { __dk?: Store }
}

const require = createRequire(import.meta.url);
const pw: Playwright = require(process.env.PLAYWRIGHT_CORE ?? resolve(import.meta.dirname, '../../listeningkit-frontend/node_modules/playwright-core'));
const OUT = resolve(import.meta.dirname, '../docs/screenshots');
const URL = process.env.DISCOKIT_URL ?? 'http://localhost:3000/';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync(OUT, { recursive: true });

const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 });
await page.goto(URL);
await page.waitForTimeout(20000);
await page.addStyleTag({ content: 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important; }' });

// The page's Redux store, found from React's tree, to put the demo on screen.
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

await dispatch({ type: 'game/loaded', payload: { lines: LINES, options: OPTIONS } });
await dispatch({ type: 'game/setPortrait', payload: { id: 'volition', cls: 'psy' } });
await page.waitForTimeout(4000);
const shot = (name: string, opts: ScreenshotOptions = {}) => page.screenshot({ path: resolve(OUT, `${name}.png`), ...opts }).then(() => console.log('wrote', name));
const scrollTo = (sel: string) => page.evaluate((s: string) => document.querySelector(s)?.scrollIntoView({ block: 'start' }), sel);

// 1. The whole game: the painting, the column of voices, the options.
await page.evaluate(() => { const o = document.querySelector('p.choice'); o?.scrollIntoView({ block: 'end' }); });
await page.waitForTimeout(1500);
await shot('game');

// 2. The voices, close up.
const col = await page.evaluate(() => { const r = document.querySelector('p.line[data-cls]')?.closest('div')?.getBoundingClientRect(); return r && { x: r.x, y: 0, width: r.width, height: 900 }; });
await page.evaluate(() => document.querySelector('p.line[data-cls="int"]')?.scrollIntoView({ block: 'start' }));
await page.waitForTimeout(800);
if (col) await shot('voices', { clip: col });

// 3. The thinking behind the turn (the plan), opened as its trace.
await page.evaluate(() => { const d = document.querySelector<HTMLDetailsElement>('details.ptree:not(.ttree)')!; d.open = true; d.querySelectorAll('details').forEach((x) => (x.open = true)); d.scrollIntoView({ block: 'start' }); });
await page.waitForTimeout(800);
await page.locator('details.ptree:not(.ttree)').screenshot({ path: resolve(OUT, 'plan.png') }); console.log('wrote plan');

// 4. What it looked up.
await page.evaluate(() => { const d = document.querySelector<HTMLDetailsElement>('details.context') ?? [...document.querySelectorAll('details')].find((x) => /looked|lookup/i.test(x.querySelector('summary')?.textContent ?? '')); if (d) { d.open = true; d.querySelectorAll('details').forEach((x) => (x.open = true)); d.scrollIntoView({ block: 'center' }); d.classList.add('dk-shot'); } });
await page.waitForTimeout(800);
const lk = await page.evaluate(() => { const r = document.querySelector('.dk-shot')?.getBoundingClientRect(); return r && { x: r.x - 40, y: r.y - 14, width: r.width + 60, height: r.height + 28 }; });
if (lk) await shot('lookups', { clip: lk });

// 5. Where the time went.
await page.evaluate(() => { const d = document.querySelector<HTMLDetailsElement>('details.ttree')!; d.open = true; d.querySelectorAll('details').forEach((x) => (x.open = true)); d.scrollIntoView({ block: 'start' }); });
await page.waitForTimeout(800);
await page.locator('details.ttree').screenshot({ path: resolve(OUT, 'timing.png') }); console.log('wrote timing');

// 6. The options: plain lines, a white check and a red check.
await page.evaluate(() => document.querySelector('p.choice')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(800);
const opts = await page.evaluate(() => { const c = [...document.querySelectorAll('p.choice')]; if (!c.length) return null; const a = c[0].getBoundingClientRect(), b = c.at(-1)!.getBoundingClientRect(); return { x: a.x - 20, y: a.y - 20, width: a.width + 40, height: b.bottom - a.y + 110 }; });
if (opts) await shot('options', { clip: opts });

// 7. While a turn runs: who's weighing in, and what it's doing.
await dispatch({ type: 'game/turnStarted' });
await dispatch({ type: 'game/thinkFaces', payload: [LOGIC, EMPATHY, ELECTRO, VOLITION].map((s, i) => ({ ...s, score: 0.9 - i * 0.1, on: true })) });
await dispatch({ type: 'game/thinkStage', payload: [{ text: 'Logic', cls: 'int' }, { text: ', ' }, { text: 'Empathy', cls: 'psy' }, { text: ' and ' }, { text: 'Volition', cls: 'psy' }, { text: ' step forward. The others listen.' }] });
await dispatch({ type: 'game/thinkPhase', payload: 'Thinking it through, plainly' });
await dispatch({ type: 'game/thinkToolCall', payload: { id: 't1', name: 'bash', what: 'log search "side project" --limit 8 --json', doing: 'Searching your messages for your side projects' } });
await page.waitForTimeout(2500);
await page.evaluate(() => document.querySelector('.think, [class*="think"]')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(800);
await shot('thinking');
await dispatch({ type: 'game/turnEnded' });

// 8-10. The screens over the game: your character, the Thought Cabinet, settings.
for (const panel of ['character', 'cabinet', 'settings']) {
  await dispatch({ type: 'game/openPanel', payload: panel });
  await page.waitForTimeout(3500);
  await shot(panel);
  await dispatch({ type: 'game/openPanel', payload: null });
  await page.waitForTimeout(1200);
}

await browser.close();

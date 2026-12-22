/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// Screenshots of DiscoKit on a phone, every screen and every card, for the README. The page is
// the running game's, but every /api call it makes is answered here by the demo's made-up
// player (web/src/lib/demo/api.ts), so no real message, name or picture can get in, and
// nothing reaches the real game.
//
//   node scripts/phoneScreenshots.ts [names]    (the game running on http://localhost:3000)
//
// WIDE=1 takes them at a computer's size; OUT sets the folder. The pictures in the way in are
// game, odds and character, into web/public/onboarding/phone and (WIDE=1) .../wide. Uses playwright-core
// (set PLAYWRIGHT_CORE to its folder) with the installed Chrome.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';

interface Route {
  request(): { url(): string; method(): string };
  fulfill(r: { status: number; contentType: string; body: string }): Promise<void>;
}
interface Page {
  goto(url: string): Promise<unknown>;
  route(url: RegExp, handler: (route: Route) => Promise<void>): Promise<void>;
  addInitScript(fn: () => void): Promise<void>;
  waitForTimeout(ms: number): Promise<void>;
  addStyleTag(opts: { content: string }): Promise<unknown>;
  evaluate<R>(fn: () => R): Promise<Awaited<R>>;
  evaluate<R, A>(fn: (arg: A) => R, arg: A): Promise<Awaited<R>>;
  screenshot(opts: { path: string; type: 'jpeg'; quality: number }): Promise<unknown>;
}
interface Playwright {
  chromium: {
    launch(opts: { executablePath: string; headless: boolean; args: string[] }): Promise<{
      newPage(opts: { viewport: { width: number; height: number }; deviceScaleFactor: number; isMobile: boolean; hasTouch: boolean }): Promise<Page>;
      close(): Promise<void>;
    }>;
  };
}
interface Action { type: string; payload?: unknown }
interface Store { dispatch(action: Action): unknown }
interface Fiber { return: Fiber | null; memoizedProps?: { store?: Store } | null }
declare global {
  interface Window { __dk?: Store }
}
type DemoAnswer = (path: string, method: string, f: typeof fetch) => Promise<Response>;

const repo = resolve(import.meta.dirname, '..');
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE ?? resolve(repo, '../listeningkit-frontend/node_modules/playwright-core')) as Playwright;
const WIDE = process.env.WIDE === '1';
const OUT = resolve(process.env.OUT ?? resolve(repo, 'docs/screenshots/phone'));
const URL_ = process.env.DISCOKIT_URL ?? 'http://localhost:3000/';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync(OUT, { recursive: true });

// The demo's server is written for the page: give it the little of a browser it asks for.
Object.assign(globalThis, { localStorage: { getItem: () => '1', setItem() {}, removeItem() {} } });
const built = await build({ configFile: false, root: repo, logLevel: 'error', build: { write: false, ssr: resolve(repo, 'web/src/lib/demo/api.ts') } });
const code = (Array.isArray(built) ? built[0] : built) as { output: { code?: string }[] };
const { demoAnswer } = (await import(`data:text/javascript;base64,${Buffer.from(code.output[0]!.code!).toString('base64')}`)) as { demoAnswer: DemoAnswer };
const assets = ((input: string) => fetch(new URL(input, URL_))) as typeof fetch;
const PHONE = { on: false, link: null, phones: 0 };

const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage(WIDE ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.route(/^https?:\/\/[^/]+\/api\//, async (route) => {
  const u = new URL(route.request().url());
  if (u.pathname === '/api/phone') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PHONE) });
  const r = await demoAnswer(u.pathname + u.search, route.request().method(), assets).catch(() => new Response('null', { status: 404 }));
  await route.fulfill({ status: r.status, contentType: r.headers.get('content-type') ?? 'application/json', body: await r.text() });
});
await page.addInitScript(() => localStorage.setItem('discokitOnboarded', '1'));
await page.goto(URL_);
await page.waitForTimeout(12000);
await page.addStyleTag({ content: 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher, .sound-blocked { display: none !important; }' });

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
const click = (sel: string) => page.evaluate((s: string) => document.querySelector<HTMLElement>(s)?.click(), sel);
const scroll = (a: [string, ScrollLogicalPosition]) => page.evaluate(([s, block]: [string, ScrollLogicalPosition]) => [...document.querySelectorAll(s)].at(-1)?.scrollIntoView({ block }), a);
const panel = (name: string | null) => dispatch({ type: 'game/openPanel', payload: name });
const step = (name: string | null) => dispatch(name ? { type: 'onboarding/show', payload: { step: name, reason: 'first' } } : { type: 'onboarding/close' });

// Each picture: how to get there, and how to put it back.
const SHOTS: [string, () => Promise<unknown>, (() => Promise<unknown>)?][] = [
  ['game', () => scroll(['p.line', 'center'])],
  ['options', () => scroll(['p.choice', 'end'])],
  ['odds', () => page.evaluate(() => { const c = document.querySelector('p.choice.white, p.choice.red, p.choice a.white, p.choice a.red') ?? document.querySelectorAll('p.choice')[2]; for (const t of ['pointerover', 'mouseover']) (c?.querySelector('a') ?? c)?.dispatchEvent(new MouseEvent(t, { bubbles: true })); }), () => page.evaluate(() => { for (const e of document.querySelectorAll('p.choice, p.choice a')) e.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); })],
  ['threads', () => click('.menu .pick button'), () => click('.card-x')],
  ['character', () => panel('character'), () => panel(null)],
  ['cabinet', () => panel('cabinet'), () => panel(null)],
  ['journal', () => panel('journal'), () => panel(null)],
  ['settings', () => panel('settings'), () => panel(null)],
  ['restart', async () => { await panel('settings'); await page.waitForTimeout(900); await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.settings .act')].at(-1)?.click()); }, async () => { await click('.card-no'); await panel(null); }],
  ['controls', () => dispatch({ type: 'game/showKeys', payload: true }), () => dispatch({ type: 'game/showKeys', payload: false })],
  ['signin', () => step('signin')],
  ['shots', () => step('shots')],
  ['tour', () => step('tour')],
  ['ready', () => step('ready'), () => step(null)],
];
const only = process.argv.slice(2);
for (const [name, go, back] of SHOTS) {
  if (only.length && !only.includes(name)) continue;
  await go();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: resolve(OUT, `${name}.jpg`), type: 'jpeg', quality: 88 });
  console.log('wrote', name);
  await back?.();
  await page.waitForTimeout(900);
}
await browser.close();

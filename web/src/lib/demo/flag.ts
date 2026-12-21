// The demo build (DISCOKIT_DEMO=1, for discokit.pages.dev): the real app, with no server.
// The page answers its own /api calls with a made-up player's life (demo/api.ts).
export const DEMO = process.env.NEXT_PUBLIC_DISCOKIT_DEMO === '1';

// The web version (DISCOKIT_WEB=1, also for Cloudflare Pages): signed in with log, the real
// game in the browser (lib/web/); not signed in, the demo.
export const WEB = process.env.NEXT_PUBLIC_DISCOKIT_WEB === '1';

// Either: a static site, no server of its own beyond Cloudflare's relays.
export const STATIC_SITE = DEMO || WEB;

// Where to get the real thing.
export const REPO_URL = 'https://github.com/matthewdonsemail-lab/DiscoKit';

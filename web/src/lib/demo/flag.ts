// The demo build (DISCOKIT_DEMO=1, for discokit.pages.dev): the real app, with no server.
// The page answers its own /api calls with a made-up player's life (demo/api.ts).
export const DEMO = process.env.NEXT_PUBLIC_DISCOKIT_DEMO === '1';

// Where to get the real thing.
export const REPO_URL = 'https://github.com/matthewdonsemail-lab/DiscoKit';

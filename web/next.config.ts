import type { NextConfig } from 'next';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The game, built the way the skill editor is: Next.js, React, Redux, Tailwind.
// The engine (../engine/) and the skill editor's own source
// (../skill-editor, a submodule) live outside web/, so Turbopack's root is the repo.
// The demo build (DISCOKIT_DEMO=1, scripts/buildDemo.ts): a static export for Cloudflare
// Pages. No server: the route handlers (route.ts) are left out, and the page answers its own
// /api calls (src/lib/demo/api.ts). Images go as they are (pre-converted to WebP).
const demo = process.env.DISCOKIT_DEMO === '1';
// The web version (DISCOKIT_WEB=1): the same static export, playing for real once you sign in
// with log (src/lib/web/), with Cloudflare Functions (functions/) for the sign-in and relays.
const web = process.env.DISCOKIT_WEB === '1';
const staticSite = demo || web;

const BUNDLED = ['three', 'jsonrepair']; // plain JavaScript the page itself uses too
const enginePackages = Object.keys((JSON.parse(readFileSync(resolve(import.meta.dirname, '../package.json'), 'utf8')) as { dependencies: Record<string, string> }).dependencies).filter((p) => !BUNDLED.includes(p));

const nextConfig: NextConfig = {
  devIndicators: false, // its badge sits on the game's own buttons on a phone
  ...(staticSite ? { output: 'export' as const, pageExtensions: ['tsx'], env: web ? { NEXT_PUBLIC_DISCOKIT_WEB: '1' } : { NEXT_PUBLIC_DISCOKIT_DEMO: '1' } } : {}),
  // The engine's own packages (the local models, the MCP client, pi's agents, Relate's graph) run
  // as plain Node packages on the server, not bundled: some hold native files that can't be. Read
  // from the repo's package.json, so one DiscoKit adds to itself works after its restart.
  serverExternalPackages: [...enginePackages, 'onnxruntime-node', 'koffi'],
  // Every route here reads live data (your messages, the thread), nothing to prerender.
  cacheComponents: false,
  turbopack: {
    root: resolve(import.meta.dirname, '..'),
    // The skill editor's files sit outside web/: their imports must find this app's
    // packages, not some other copy up the folder tree (two Reacts break hooks).
    resolveAlias: Object.fromEntries(['react', 'react-dom', 'react-redux', '@reduxjs/toolkit', 'redux', 'next'].map((m) => [m, `./node_modules/${m}`])),
    rules: {
      '*.css': [
        // The skill editor's own styles, scoped to the character panel (.editor) as they load.
        {
          condition: { path: /skill-editor[\\/]src[\\/]styles[\\/]/ },
          loaders: [resolve(import.meta.dirname, 'loaders/scope-editor-css.cts')],
          as: '*.js',
        },
        { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
      ],
    },
  },
  // Images through Next's optimizer: the skill cards (PNG, ~230 KB each) go out as WebP or
  // AVIF at the size they're shown, a few tens of KB.
  images: staticSite ? { unoptimized: true } : { formats: ['image/avif', 'image/webp'], qualities: [75, 90] },
};

export default nextConfig;

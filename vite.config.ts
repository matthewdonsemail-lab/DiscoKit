import { defineConfig, type Plugin } from 'vite';
import { readFileSync, writeFileSync, existsSync, createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import { logSearchPlugin, lifeGamePlugin } from './engine/vite/index.ts';
import { Compiler } from 'inkjs/full';
import { OWNER_HANDLES } from './engine/config/index.ts';

const root = resolve(import.meta.dirname, 'discoelysiumgame');
const inkFile = resolve(root, 'discoelysiumgame.ink');
const storyFile = resolve(root, 'discoelysiumgame.json');

function compileInk() {
  const compiler = new Compiler(readFileSync(inkFile, 'utf8'));
  try {
    const json = compiler.Compile().ToJson();
    writeFileSync(storyFile, json);
    console.log('[ink] compiled discoelysiumgame.ink');
    return true;
  } catch (e) {
    console.error('[ink] compile failed:', [...compiler.errors].join('\n') || (e as Error).message);
    return false;
  }
}

// Recompile the story (discoelysiumgame.json, which src/pages/story.ts imports) when the .ink
// changes, and reload the page on any other change in the game folder.
const inkLiveReload: Plugin = {
  name: 'ink-live-reload',
  buildStart() {
    compileInk();
  },
  configureServer(server) {
    server.watcher.add(root);
    server.watcher.on('change', (file) => {
      const f = resolve(file);
      if (f === inkFile) {
        if (compileInk()) server.ws.send({ type: 'full-reload' });
      } else if (f.startsWith(root) && f !== storyFile) {
        server.ws.send({ type: 'full-reload' });
      }
    });
  },
};

// Your sound effects live outside the game folder (and outside git), in
// sfx/Sound Effects. Serve them at /sfx/ for the game to play.
const sfxDir = resolve(import.meta.dirname, 'sfx', 'Sound Effects');
const sfxServe: Plugin = {
  name: 'sfx-serve',
  configureServer(server) {
    server.middlewares.use('/sfx/', (req, res, next) => {
      const name = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^\/+/, '');
      const file = resolve(sfxDir, name);
      if (!file.startsWith(sfxDir) || !existsSync(file)) return next();
      res.setHeader('Content-Type', file.endsWith('.wav') ? 'audio/wav' : 'application/octet-stream');
      res.setHeader('Cache-Control', 'max-age=3600');
      createReadStream(file).pipe(res);
    });
  },
};

export default defineConfig({
  root,
  // The player's handles, from .env.local, for the pages that mark your own lines.
  define: { __OWNER_HANDLES__: JSON.stringify(OWNER_HANDLES) },
  plugins: [
    inkLiveReload,
    sfxServe,
    logSearchPlugin(resolve(root, 'skills')),
    lifeGamePlugin({ root, gameDb: resolve(import.meta.dirname, 'data/disco-api/disco.db') }),
  ],
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        skills: resolve(root, 'skills.html'),
        pairs: resolve(root, 'pairs.html'),
        voices: resolve(root, 'voices.html'),
      },
    },
  },
  server: { port: 5173, strictPort: true },
});

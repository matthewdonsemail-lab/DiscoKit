// The Vite dev server's routes, over the same game as the Next.js app.
//   GET  /api/session        the current thread and its options (a new one opens with options)
//   POST /api/session/new    close it and start a new thread
//   POST /api/turn {say} | {option}   streams: check, each voice, options (one JSON per line)
//   POST /api/voices {message}        the old voices page, same turn as JSON
//   GET  /api/stats                   your skill levels from log.db (stats/); ?fresh=1 recomputes
//   POST /api/character {levels}      your levels as set on the character page, kept in data/character.json
//   GET  /api/voice/<file>.mp3        a voice's line, spoken (voice/)
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { createLifeGame, type GameOptions } from '../game/index.ts';
import type { TurnRequest } from '../types/index.ts';
import { errorText, readBody, sendJson } from './http.ts';

export function lifeGamePlugin(opts: GameOptions): Plugin {
  const game = createLifeGame(opts);
  return {
    name: 'life-game',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        const send = (code: number, body: unknown) => sendJson(res, code, body);
        try {
          const mp3 = /^\/api\/voice\/([0-9a-f]{16}\.mp3)$/.exec(url);
          if (mp3) {
            const file = await game.voiceFile(mp3[1]);
            if (!file) return next();
            res.setHeader('Content-Type', 'audio/mpeg');
            res.setHeader('Cache-Control', 'max-age=31536000, immutable');
            return res.end(readFileSync(file));
          }
          if (url === '/api/stats') return send(200, game.stats({ fresh: (req.url ?? '').includes('fresh=1') }));
          if (url === '/api/character' && req.method === 'POST') return send(200, game.saveCharacter(await readBody<Parameters<typeof game.saveCharacter>[0]>(req)));
          if (url === '/api/session' && req.method === 'GET') return send(200, await game.session());
          if (url === '/api/session/new' && req.method === 'POST') return send(200, game.newSession());
          if (url === '/api/voices' && req.method === 'POST') return send(200, await game.voices((await readBody<{ message: string }>(req)).message));
          if (url === '/api/turn' && req.method === 'POST') {
            const body = await readBody<TurnRequest>(req);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/x-ndjson');
            await game.turn(body, (o) => res.write(JSON.stringify(o) + '\n'));
            return res.end();
          }
          return next();
        } catch (e) {
          console.error('[life]', e);
          send(500, { error: errorText(e) });
        }
      });
    },
  };
}

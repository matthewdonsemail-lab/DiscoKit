'use client';

// DiscoKit restarting on a change it made to itself, on the game's card: going down, with what
// it's becoming, then "DiscoKit has Reloaded" once it's back, and the first voice has its say.
import { useCallback, useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector, useAppStore } from '~/store/hooks';
import { game } from '~/store/gameSlice';
import { play } from '~/lib/audio';
import { pulse } from '~/lib/prism';
import { readTime } from '~/lib/rules';
import { secondsDown } from '~/lib/reload';
import { runTurn } from '~/lib/turn';
import Card from './Card';

export default function Reloaded() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const r = useAppSelector((s) => s.game.reload);
  const stage = r?.stage;
  const [gone, setGone] = useState(0);

  const close = useCallback(() => {
    const now = store.getState().game.reload;
    if (now?.stage !== 'back') return;
    dispatch(game.setReload(null));
    if (now.line && !now.said) void runTurn(store, { reload: now.id });
  }, [dispatch, store]);

  useEffect(() => {
    if (stage === 'down') {
      void play('reloading');
      const from = Date.now();
      const t = setInterval(() => setGone(Math.floor((Date.now() - from) / 1000)), 250);
      return () => clearInterval(t);
    }
    if (stage !== 'back') return;
    void play('reloaded');
    void play('reloadedRing', { delay: 1.1 });
    pulse(1, '#cc4320');
    const now = store.getState().game.reload!;
    const t = setTimeout(close, 3500 + readTime([now.title, ...now.changes].join(' ')));
    return () => clearTimeout(t);
  }, [stage, close, store]);

  if (!r) return null;
  const down = r.stage === 'down';
  const took = secondsDown(r);
  return (
    <div role='status'>
      <Card key={r.stage} className={`reload-card ${r.stage}`} title={down ? 'DiscoKit is Reloading' : 'DiscoKit has Reloaded'} onClose={down ? undefined : close} onKeyDown={(e) => { if (down) e.stopPropagation(); }}>
        <p className='card-text'>{r.title}</p>
        {r.changes.length > 0 && (
          <ul className='reload-changes'>
            {r.changes.map((c, i) => <li key={i} style={{ animationDelay: `${0.35 + i * 0.22}s` }}>{c}</li>)}
          </ul>
        )}
        <hr className='card-rule' />
        {down ? <p className='reload-note'>Everything stops and starts again. {gone > 0 && `${gone} s`}</p> : (
          <>
            <p className='reload-note'>{took ? `Gone for ${took} ${took === 1 ? 'second' : 'seconds'}.` : 'Back.'} The same game, changed.</p>
            <button className='card-go' data-first onClick={close}>Continue</button>
          </>
        )}
      </Card>
    </div>
  );
}

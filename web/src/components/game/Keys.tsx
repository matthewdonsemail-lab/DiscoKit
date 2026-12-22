'use client';

// Ctrl+K: every keyboard control, and what you can do right now. Type to narrow it down, up
// and down to pick, Enter to do it. Each one that has a key does it by pressing that key, so
// what's listed here is always what the key does.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { game } from '~/store/gameSlice';
import { play } from '~/lib/audio';

type Item = { group: string; keys: string[]; label: string; run?: () => void };
const press = (key: string) => () => void window.dispatchEvent(new KeyboardEvent('keydown', { key }));

export default function Keys() {
  const open = useAppSelector((s) => s.game.keys);
  return open ? <Sheet /> : null;
}

function Sheet() {
  const dispatch = useAppDispatch();
  const options = useAppSelector((s) => s.game.options);
  const busy = useAppSelector((s) => s.game.busy);
  const panel = useAppSelector((s) => s.game.panel);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const items = useMemo<Item[]>(() => {
    const inGame = (key: string) => (panel ? undefined : press(key)); // these rest while a screen is open
    return [
      ...(!panel && !busy ? options.map((o, i): Item => ({ group: 'Your options now', keys: [String(i + 1)], label: `${o.skill ? `[${o.skill} · ${o.difficulty}] ` : ''}${o.text}`, run: press(String(i + 1)) })) : []),
      { group: 'Playing', keys: ['Space', '↵'], label: 'Continue, or cut a voice short', run: busy ? inGame(' ') : undefined },
      { group: 'Playing', keys: ['1', '–', '9'], label: 'Pick an option by its number' },
      { group: 'Playing', keys: ['S'], label: 'Say something yourself', run: inGame('s') },
      { group: 'Playing', keys: ['↵'], label: 'Say what you typed' },
      { group: 'Playing', keys: ['Shift', '↵'], label: 'New line while typing' },
      { group: 'Listening', keys: ['←'], label: 'Hear the line before', run: inGame('ArrowLeft') },
      { group: 'Listening', keys: ['→'], label: 'Hear the next line', run: inGame('ArrowRight') },
      { group: 'Listening', keys: ['/'], label: 'Play the latest turn from its first line', run: inGame('/') },
      { group: 'Screens', keys: ['T'], label: 'Thought Cabinet', run: press('t') },
      { group: 'Screens', keys: ['C'], label: 'Character', run: press('c') },
      { group: 'Screens', keys: ['J'], label: 'Journal', run: press('j') },
      { group: 'Screens', keys: [], label: 'Settings', run: () => dispatch(game.openPanel('settings')) },
      { group: 'Screens', keys: ['Esc'], label: 'Close a screen, stop the voice or leave the text box', run: press('Escape') },
      { group: 'Screens', keys: ['Ctrl', 'K'], label: 'These controls' },
    ];
  }, [options, busy, panel, dispatch]);
  const shown = items.filter((x) => q.toLowerCase().split(/\s+/).every((w) => `${x.group} ${x.label} ${x.keys.join(' ')}`.toLowerCase().includes(w)));
  const can = shown.filter((x) => x.run);
  const picked = can[Math.min(at, can.length - 1)];
  useEffect(() => {
    list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }, [picked]);

  const close = () => dispatch(game.showKeys(false));
  const go = (x?: Item) => {
    if (!x?.run) return;
    play('pick');
    close();
    setTimeout(x.run, 0); // once this is gone, so the key lands on the game
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') return; // the game closes it
    e.stopPropagation();
    if (e.key === 'Escape') return void close();
    if (e.key === 'Tab') return e.preventDefault();
    if (e.key === 'Enter') {
      e.preventDefault();
      return go(picked);
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!can.length) return;
      play('hover');
      setAt((Math.min(at, can.length - 1) + (e.key === 'ArrowDown' ? 1 : -1) + can.length) % can.length);
    }
  };

  return (
    <div className='keys-screen' onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }} onKeyDown={onKeyDown}>
      <div className='keys' role='dialog' aria-modal='true' aria-label='Keyboard controls'>
        <header>
          <h2>Controls</h2>
          <input autoFocus value={q} placeholder='What do you want to do?' aria-label='Find a control' onChange={(e) => { setQ(e.target.value); setAt(0); }} />
        </header>
        <div className='list' ref={list}>
          {[...new Set(shown.map((x) => x.group))].map((g) => (
            <section key={g}>
              <h3>{g}</h3>
              {shown.filter((x) => x.group === g).map((x) => (
                <button key={`${x.keys.join('')}${x.label}`} tabIndex={-1} disabled={!x.run} className={x === picked ? 'on' : ''} onMouseMove={() => { if (x.run && x !== picked) setAt(can.indexOf(x)); }} onClick={() => go(x)}>
                  <span>{x.label}</span>
                  <span className='combo'>{x.keys.map((k, n) => (k === '–' ? <i key={n}>–</i> : <kbd key={n}>{k}</kbd>))}</span>
                </button>
              ))}
            </section>
          ))}
          {!shown.length && <p className='none'>Nothing by that name.</p>}
        </div>
        <footer>
          <span><kbd>↑</kbd> <kbd>↓</kbd> pick</span>
          <span><kbd>↵</kbd> do it</span>
          <span><kbd>Esc</kbd> close</span>
        </footer>
      </div>
    </div>
  );
}

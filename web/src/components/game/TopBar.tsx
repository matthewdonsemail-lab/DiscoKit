'use client';

// The header across every screen: the game, the Thought Cabinet and your character. Out of
// sight so each screen has the whole frame; it slides down when the mouse reaches the top
// edge. With a screen open over the game, the ✕ at its right closes it.
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { game, type Panel } from '~/store/gameSlice';
import { play } from '~/lib/audio';

const TABS: [Panel, string, string][] = [
  [null, 'Game', ''],
  ['cabinet', 'Thought Cabinet', 'T'],
  ['character', 'Character', 'C'],
  ['settings', 'Settings', ''],
];

export default function TopBar() {
  const panel = useAppSelector((s) => s.game.panel);
  const dispatch = useAppDispatch();
  const open = (p: Panel) => {
    play('hover');
    dispatch(game.openPanel(p));
  };
  return (
    <div className='topbar-zone'>
      <nav className='topbar'>
        {TABS.map(([p, label, key]) => (
          <button key={label} className={panel === p ? 'on' : ''} onClick={() => open(p)}>
            {label}
            {key && <kbd>{key}</kbd>}
          </button>
        ))}
        {panel && (
          <button className='x' onClick={() => open(null)} title='Close (Esc)' aria-label='Close'>
            ✕
          </button>
        )}
      </nav>
    </div>
  );
}

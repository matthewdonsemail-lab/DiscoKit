'use client';

// The Thought Cabinet screen, as the game lays it out: the cabinet, over the game's own
// painting (lib/prism.ts turns it all thermogram while this is open), and the thought you're
// looking at on the right. All from your saved game.
import { useEffect } from 'react';
import { useAppDispatch } from '~/store/hooks';
import { cabinet } from '~/store/cabinetSlice';
import ThoughtTree from './ThoughtTree';
import ThoughtInfo from './ThoughtInfo';

export default function Cabinet({ leaving = false, onClose }: { leaving?: boolean; onClose: () => void }) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    fetch('/api/cabinet').then((r) => r.json()).then((v) => dispatch(cabinet.setView(v))).catch(() => {});
  }, [dispatch]);
  return (
    <div className={`cabinet-screen${leaving ? ' leaving' : ''}`}>
      <button className='panel-x' onClick={onClose} title='Close (Esc)' aria-label='Close'>✕</button>
      {/* The stats panel (StatsPanel) is hidden for now: just the cabinet and the thought. */}
      <ThoughtTree />
      <ThoughtInfo />
    </div>
  );
}

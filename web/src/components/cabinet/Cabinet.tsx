'use client';

// The Thought Cabinet screen, as the game lays it out: your stats on the left, the cabinet
// in the middle, the thought you're looking at on the right. All from your saved game.
import { useCallback, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { cabinet } from '~/store/cabinetSlice';
import { settings, readSettings } from '~/store/settingsSlice';
import { initAudio, applySettings } from '~/lib/audio';
import ThoughtTree from './ThoughtTree';
import ThoughtInfo from './ThoughtInfo';

// overlay: opened over the game (the game already runs sound and settings); else its own page.
export default function Cabinet({ overlay = false, leaving = false, onClose }: { overlay?: boolean; leaving?: boolean; onClose?: () => void }) {
  const dispatch = useAppDispatch();
  const { volumes, muted } = useAppSelector((s) => s.settings);
  const reload = useCallback(() => {
    fetch('/api/cabinet').then((r) => r.json()).then((v) => dispatch(cabinet.setView(v)));
  }, [dispatch]);
  useEffect(() => {
    if (!overlay) {
      dispatch(settings.hydrate(readSettings()));
      initAudio();
    }
    reload();
  }, [dispatch, reload, overlay]);
  useEffect(() => {
    if (!overlay) applySettings(volumes, muted);
  }, [volumes, muted, overlay]);
  const body = (
    <>
      {onClose && <button className='panel-x' onClick={onClose} title='Close (Esc)' aria-label='Close'>✕</button>}
      {/* The stats panel (StatsPanel) is hidden for now: just the cabinet and the thought. */}
      <ThoughtTree />
      <ThoughtInfo />
    </>
  );
  return overlay ? <div className={`cabinet-screen${leaving ? ' leaving' : ''}`}>{body}</div> : <div className='game cabinet-screen'>{body}</div>;
}

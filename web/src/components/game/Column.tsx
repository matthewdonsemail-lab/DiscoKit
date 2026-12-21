'use client';

// The column: the header, the thread, what's being decided, your options and the chat box.
// It scrolls itself; its painted paper scrolls with it, and its film strip spins on a check.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useAppSelector, useAppStore } from '~/store/hooks';
import { setStripElement } from '~/lib/strip';
import { speakLine, stopLine } from '~/lib/audio';
import { setHue, setThermal } from '~/lib/prism';
import { skip, showSpeaker } from '~/lib/turn';
import { LineView } from './Lines';
import { portrait } from '~/lib/rules';
import { thoughtPicture } from '~/lib/thoughts';
import ThinkBlock from './ThinkBlock';
import Options from './Options';
import ChatBox from './ChatBox';

export default function Column({ columnRef }: { columnRef: React.RefObject<HTMLDivElement | null> }) {
  const { lines, loading, arrived, live } = useAppSelector((s) => s.game);
  const think = useAppSelector((s) => s.game.think);
  const cont = useAppSelector((s) => s.game.continue);
  const contWait = useAppSelector((s) => s.game.continueWait);
  const optionCount = useAppSelector((s) => s.game.options.length);
  const firstFresh = useRef<number | null>(null);
  const store = useAppStore();
  const replaying = useRef(0); // the newest replay; an older one ending doesn't end the thermogram

  useEffect(() => {
    setStripElement(columnRef.current);
    return () => setStripElement(null);
  }, [columnRef]);

  // Start at the latest lines while still hidden under the skeleton; once playing,
  // each new line scrolls into view. Only the column scrolls, never the page.
  useLayoutEffect(() => {
    const c = columnRef.current;
    if (!c) return;
    if (loading) c.scrollTo({ top: c.scrollHeight, behavior: 'instant' });
    else if (live) c.scrollTo({ top: c.scrollHeight, behavior: 'smooth' });
  }, [lines.length, loading, live, think?.stageKey, think?.faces.length, optionCount, cont, columnRef]);

  // On arrival, the newest lines write in one after another; older ones just appear.
  if (arrived && firstFresh.current == null) firstFresh.current = Math.max(0, lines.length - 9);
  const writeIn = (i: number) => (arrived && firstFresh.current != null && i >= firstFresh.current && !live ? (i - firstFresh.current) * 110 : undefined);

  // Click a line to hear it (again): it never moves the turn on, and a line whose voice
  // hasn't come yet just waits. A click anywhere else in the column moves the turn on.
  const onClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('a, form, button, details, summary')) return;
    const line = t.closest('p[data-id]') as HTMLElement | null;
    if (line && !line.dataset.audio) return;
    const spoken = line;
    if (spoken) {
      stopLine();
      // The painting goes thermal in the speaker's colour while the line plays, then back.
      setHue(spoken.dataset.cls ?? '');
      showSpeaker(store, spoken.dataset.id, spoken.dataset.cls ?? ''); // their portrait, or the thought's picture
      setThermal(true);
      const mine = ++replaying.current;
      return void speakLine(spoken.dataset.audio!).finally(() => {
        if (mine === replaying.current && !store.getState().game.busy) setThermal(false);
      });
    }
    skip();
  };

  return (
    <div ref={columnRef} className={`column${loading ? ' loading prep' : ''}`} onClick={onClick}>
      <div className='header'>
        <h1>Disco Elysium</h1>
        <h2>your life</h2>
      </div>
      {lines.map((l, i) => (
        <LineView key={l.key} line={l} d={writeIn(i)} />
      ))}
      <ThinkBlock />
      {cont && (
        <div className={`options continue${contWait ? ' waiting' : ''}`}>
          <p className='choice'>
            {/* Greyed, saying what it waits on; then that fades out and CONTINUE fades in. */}
            <a onClick={(e) => { e.stopPropagation(); skip(); }} aria-disabled={!!contWait}>
              <span key={contWait ? 'wait' : 'go'} className='label'>
                {contWait ? (
                  <>
                    {contWait.id && <img className='who' src={contWait.id.startsWith('thought:') ? thoughtPicture(contWait.id.slice(8)) : portrait(contWait.id)} alt='' />}
                    <span>{contWait.text}</span>
                  </>
                ) : (
                  'Continue'
                )}
              </span>
            </a>
          </p>
        </div>
      )}
      <Options columnRef={columnRef} />
      <ChatBox />
    </div>
  );
}

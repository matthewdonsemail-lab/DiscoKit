'use client';

// The game's notices, floating low in the middle of the screen: a glowing white icon over two
// torn black strips. One at a time, as the game does it (measured from footage of it): in
// within a tenth of a second, held, then the words slide off to a side as the icon fades.
import { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { game, type Notice } from '~/store/gameSlice';
import { play } from '~/lib/audio';

const HOLD = 2600;
const HOLD_NEXT = 1600; // with another one waiting
const OUT = 300;

// The character sheet's icon: six cards.
export const SixCards = () => (
  <svg viewBox='0 0 176 164' fill='none' stroke='currentColor' strokeWidth='7' aria-hidden>
    {[0, 1, 2].flatMap((x) => [0, 1].map((y) => <rect key={`${x}${y}`} x={5 + x * 62} y={5 + y * 86} width='42' height='68' rx='9' />))}
  </svg>
);

// The journal's: a spiral notebook, leaning.
export const Notebook = () => (
  <svg viewBox='0 0 176 164' fill='none' stroke='currentColor' strokeWidth='7' strokeLinecap='round' aria-hidden>
    <path d='M54 8h92L124 156H30z' strokeLinejoin='round' />
    <path d='M84 38h40' strokeWidth='12' />
    <path d='M42 26h20M38 48h20M35 70h20M31 92h20M28 114h20M24 136h20' />
  </svg>
);

export default function Notices() {
  const dispatch = useAppDispatch();
  const now = useAppSelector((s) => s.game.notices[0]) as Notice | undefined;
  const more = useAppSelector((s) => s.game.notices.length > 1);
  const [leaving, setLeaving] = useState<number | null>(null);
  const key = now?.key;
  useEffect(() => {
    if (now) play(({ experience: 'experience', level: 'levelUp', task: 'taskGained' } as const)[now.kind]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (key == null) return;
    const out = setTimeout(() => setLeaving(key), more ? HOLD_NEXT : HOLD);
    const gone = setTimeout(() => dispatch(game.noticed(key)), (more ? HOLD_NEXT : HOLD) + OUT);
    return () => { clearTimeout(out); clearTimeout(gone); };
  }, [key, more, dispatch]);
  if (!now) return null;
  return (
    <div key={now.key} className={`notice${leaving === now.key ? ' leaving' : ''}`} role='status'>
      {now.kind === 'task' ? <Notebook /> : <SixCards />}
      <div className='words'>
        <span className='strip title'>{now.title}</span>
        <span className='strip'>{now.text}</span>
      </div>
    </div>
  );
}

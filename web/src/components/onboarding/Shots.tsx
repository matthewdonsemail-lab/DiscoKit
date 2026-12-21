'use client';

// Three shots of what DiscoKit does, one at a time, then Continue on to the tour.
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useAppDispatch } from '~/store/hooks';
import { onboarding } from '~/store/onboardingSlice';
import { play } from '~/lib/audio';

const SHOTS: { src: string; alt: string }[] = [
  { src: '/onboarding/game.jpg', alt: 'The 24 skills read your life and talk back' },
  { src: '/onboarding/thinking.jpg', alt: 'While it runs: who stepped forward, and what it’s doing now' },
  { src: '/onboarding/character.jpg', alt: 'Your character: skill levels read from how you actually talk' },
];

export default function Shots() {
  const dispatch = useAppDispatch();
  const [i, setI] = useState(0);
  const last = i === SHOTS.length - 1;
  const next = () => {
    play('pick');
    if (last) dispatch(onboarding.show({ step: 'tour' }));
    else setI(i + 1);
  };
  const back = () => i > 0 && setI(i - 1);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next(); // Enter presses the focused button itself
      if (e.key === 'ArrowLeft') back();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
  return (
    <div className='ob-card ob-shots' role='dialog' aria-modal='true' aria-label='What DiscoKit does'>
      <div className='ob-shot'>
        {SHOTS.map((s, k) => (
          <Image key={s.src} src={s.src} alt={s.alt} className={k === i ? 'on' : ''} fill sizes='(max-width: 1148px) 100vw, 1100px' priority={k === 0} />
        ))}
      </div>
      <div className='ob-shots-bar'>
        <div className='ob-dots' aria-label={`Shot ${i + 1} of ${SHOTS.length}`}>
          {SHOTS.map((s, k) => (
            <button key={s.src} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Shot ${k + 1}`} />
          ))}
        </div>
        <button className='ob-primary' onClick={next} autoFocus>
          {last ? 'Continue' : 'Next'} <span aria-hidden>→</span>
        </button>
      </div>
    </div>
  );
}

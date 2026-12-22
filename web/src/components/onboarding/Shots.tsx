'use client';

// Three shots of what DiscoKit does, one at a time, then Continue on to the tour. A phone
// gets the phone's own pictures. Both sets are the made-up player's (scripts/phoneScreenshots.ts).
import { useEffect, useState } from 'react';
import { getImageProps } from 'next/image';
import Card from '~/components/game/Card';
import { useAppDispatch } from '~/store/hooks';
import { onboarding } from '~/store/onboardingSlice';
import { PHONE } from '~/lib/touch';
import { play } from '~/lib/audio';

const SHOTS = [
  { file: 'game', title: 'The 24 skills talk back', body: 'Say something, and the skills that fit step forward. They answer from your real messages, each in its own voice.' },
  { file: 'odds', title: 'Pick, or say it yourself', body: 'A white check can be tried again later. A red check is one shot.' },
  { file: 'character', title: 'It reads who you are', body: 'Four attributes and 24 skills, their levels read from how you actually talk.' },
];

function Picture({ file, on, first }: { file: string; on: boolean; first: boolean }) {
  const wide = getImageProps({ src: `/onboarding/wide/${file}.jpg`, alt: '', width: 1440, height: 900, sizes: '900px', loading: first ? 'eager' : 'lazy' }).props;
  const phone = getImageProps({ src: `/onboarding/phone/${file}.jpg`, alt: '', width: 780, height: 1688, sizes: '90vw' }).props;
  return (
    <picture className={on ? 'on' : ''}>
      <source media={PHONE} srcSet={phone.srcSet ?? phone.src} sizes={phone.sizes} />
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <img {...wide} />
    </picture>
  );
}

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
    <Card title={SHOTS[i].title} className='ob-shots' bare>
      <div className='ob-shot'>
        {SHOTS.map((s, k) => <Picture key={s.file} file={s.file} on={k === i} first={k === 0} />)}
      </div>
      <p className='card-text'>{SHOTS[i].body}</p>
      <button className='card-go' onClick={next} data-first>
        Continue
      </button>
      <div className='ob-dots' aria-label={`Shot ${i + 1} of ${SHOTS.length}`}>
        {SHOTS.map((s, k) => (
          <button key={s.file} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Shot ${k + 1}`} />
        ))}
      </div>
    </Card>
  );
}

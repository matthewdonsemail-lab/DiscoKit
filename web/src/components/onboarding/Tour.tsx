'use client';

// How to use the screen, pointed out on the real thing: a lit cut-out around each part and
// a card beside it. Parts that aren't on screen yet (no options before the first turn) are
// skipped.
import { useEffect, useState } from 'react';
import { useAppDispatch } from '~/store/hooks';
import { onboarding } from '~/store/onboardingSlice';
import { play } from '~/lib/audio';

type Stop = { title: string; body: string; find: () => DOMRect | null };

const rectOf = (selector: string) => () => {
  const el = document.querySelector(selector);
  const r = el?.getBoundingClientRect();
  return r && r.width && r.height ? r : null;
};

const STOPS: Stop[] = [
  { title: 'Say anything', body: 'Type here and press Enter. The skills that fit what you said step forward and answer from your messages.', find: rectOf('.game .chat') },
  { title: 'Or pick an option', body: 'Press its number. A white check rolls 2d6 plus your skill and can be tried again later; a red check is one shot.', find: rectOf('.game .options') },
  { title: 'The painting', body: 'It turns to whoever is speaking, and glows with their voice.', find: rectOf('.game .portrait') },
  { title: 'Your threads and sound', body: 'Down here: your threads, a new one, and the sound.', find: rectOf('.game .menu') },
  { title: 'Everything else, up top', body: 'Move to the top edge: the Thought Cabinet (T), your Character (C) and Settings.', find: () => new DOMRect(0, 0, innerWidth, 56) },
];

const PAD = 10;

export default function Tour() {
  const dispatch = useAppDispatch();
  const [i, setI] = useState(0);
  // The stops on screen when the tour starts, in order (it only ever renders in the browser).
  const [stops] = useState<Stop[]>(() => STOPS.filter((s) => s.find()));
  const stop = stops[i];
  // Measured as it renders; a resize renders it again.
  const [, setSize] = useState(0);
  useEffect(() => {
    const resized = () => setSize(innerWidth * 10000 + innerHeight);
    addEventListener('resize', resized);
    return () => removeEventListener('resize', resized);
  }, []);
  const rect = stop?.find() ?? null;
  const last = i >= stops.length - 1;
  const next = () => {
    play('pick');
    if (last) dispatch(onboarding.show({ step: 'ready' }));
    else setI(i + 1);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next(); // Enter presses the focused button itself
      if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
  if (!stop || !rect) return null;
  const hole = { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 };
  // The card goes on whichever side of the cut-out has more room.
  const below = hole.top + hole.height + 220 < innerHeight;
  const left = Math.min(Math.max(16, hole.left), innerWidth - 400);
  const card = below ? { left, top: hole.top + hole.height + 16 } : { left, top: Math.max(16, hole.top - 16 - 200) };
  return (
    <div className='ob-tour' role='dialog' aria-modal='true' aria-label='How to play'>
      <div className='ob-hole' style={hole} />
      <div className='ob-card ob-tip' style={card}>
        <p className='ob-label'>
          How to play · {i + 1} of {stops.length}
        </p>
        <h3>{stop.title}</h3>
        <p className='ob-body'>{stop.body}</p>
        <div className='ob-row'>
          <button className='ob-quiet' onClick={() => dispatch(onboarding.show({ step: 'ready' }))}>
            Skip
          </button>
          <button className='ob-primary' onClick={next} autoFocus>
            {last ? 'Done' : 'Next'} <span aria-hidden>→</span>
          </button>
        </div>
      </div>
    </div>
  );
}

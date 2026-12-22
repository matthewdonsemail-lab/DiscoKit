'use client';

// How to use the screen, pointed out on the real thing: a lit cut-out around each part and
// a card beside it. Parts that aren't on screen yet (no options before the first turn) are
// skipped.
import { useEffect, useReducer, useState } from 'react';
import { useAppDispatch } from '~/store/hooks';
import { onboarding } from '~/store/onboardingSlice';
import Card from '~/components/game/Card';
import { onPhone } from '~/lib/touch';
import { play } from '~/lib/audio';

type Stop = { title: string; body: string; touch?: string; at: string }; // touch: said on a phone

const STOPS: Stop[] = [
  { title: 'Say anything', body: 'Type here and press Enter. The skills that fit what you said step forward and answer from your messages.', touch: 'Type here and tap SAY. The skills that fit what you said step forward and answer from your messages.', at: '.game .chat' },
  { title: 'Or pick an option', body: 'Press its number. A white check rolls 2d6 plus your skill and can be tried again later; a red check is one shot.', touch: 'Tap one. A white check rolls 2d6 plus your skill and can be tried again later; a red check is one shot.', at: '.game .options' },
  { title: 'The painting', body: 'It turns to whoever is speaking, and glows with their voice.', at: '.game .portrait' },
  { title: 'Your threads', body: 'Your old conversations, and starting a new one.', at: '.game .menu' },
  { title: 'Everything else', body: 'Your Character (C), Journal (J), Thought Cabinet (T) and Settings.', touch: 'Your character, journal, Thought Cabinet and settings.', at: '.game .hud .film' },
];
const rectOf = (at: string): DOMRect | null => {
  const r = document.querySelector(at)?.getBoundingClientRect();
  return r && r.width && r.height ? r : null;
};

const PAD = 8, ROOM = 300, EDGE = 14;

export default function Tour() {
  const dispatch = useAppDispatch();
  const [i, setI] = useState(0);
  // The stops on screen when the tour starts, in order (it only ever renders in the browser).
  const [stops] = useState<Stop[]>(() => STOPS.filter((s) => rectOf(s.at)));
  const stop = stops[i];
  // Measured as it renders; a resize renders it again.
  const [, measure] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    // Into view first, if it's further down the page than you are.
    if (stop) document.querySelector(stop.at)?.scrollIntoView({ block: 'center' });
    measure();
  }, [stop]);
  useEffect(() => {
    const resized = () => measure();
    addEventListener('resize', resized);
    return () => removeEventListener('resize', resized);
  }, []);
  const rect = stop ? rectOf(stop.at) : null;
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
  // The card goes under it if there's room, or over it, or along the bottom of the screen.
  const left = Math.max(EDGE, Math.min(hole.left, innerWidth - Math.min(400, innerWidth - EDGE * 2) - EDGE));
  const card = hole.top + hole.height + ROOM < innerHeight ? { left, top: hole.top + hole.height + 14 } : hole.top > ROOM ? { left, bottom: innerHeight - hole.top + 14 } : { left, bottom: EDGE };
  return (
    <div className='ob-tour'>
      <div className='ob-hole' style={hole} />
      <Card key={i} title={stop.title} className='ob-tip' style={card} bare>
        <p className='card-text'>{(onPhone() && stop.touch) || stop.body}</p>
        <button className='card-go' onClick={next} data-first>
          {last ? 'Done' : 'Continue'}
        </button>
        <button className='card-no' onClick={() => dispatch(onboarding.show({ step: 'ready' }))}>
          Skip the tour ({i + 1} of {stops.length})
        </button>
      </Card>
    </div>
  );
}

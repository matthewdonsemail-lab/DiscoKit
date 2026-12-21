'use client';

// The way in, over the game: sign in with log, three shots, the tour, then ready. Opens on a
// first visit and when log sends you back here (?log=signedIn, or ?log=error&reason=...);
// the sign-in opens again whenever you try to play with no log.
import { useEffect } from 'react';
import { useAppDispatch, useAppSelector, useAppStore } from '~/store/hooks';
import { onboarding, onboarded } from '~/store/onboardingSlice';
import { refreshLog } from '~/lib/log';
import SignIn from './SignIn';
import Shots from './Shots';
import Tour from './Tour';
import Ready from './Ready';
import CardDrift from './CardDrift';
import './onboarding.css';

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const step = useAppSelector((s) => s.onboarding.step);

  useEffect(() => {
    (async () => {
      const params = new URLSearchParams(location.search);
      const back = params.get('log');
      if (back) history.replaceState(null, '', location.pathname); // tidy the address bar
      await refreshLog(store);
      if (back === 'signedIn') dispatch(onboarding.show({ step: onboarded() ? 'ready' : 'shots' }));
      else if (back === 'error') dispatch(onboarding.show({ step: 'signin', error: params.get('reason') ?? 'something went wrong' }));
      else if (!onboarded()) dispatch(onboarding.show({ step: 'signin', reason: 'first' }));
    })();
  }, [dispatch, store]);

  if (!step) return null;
  const play = () => {
    dispatch(onboarding.finish());
    onDone();
  };
  return (
    <div className={`ob ob-step-${step}`}>
      {step === 'signin' ? <CardDrift /> : step !== 'tour' && <div className='ob-backdrop' />}
      {step === 'signin' && <SignIn />}
      {step === 'shots' && <Shots />}
      {step === 'tour' && <Tour />}
      {step === 'ready' && <Ready onPlay={play} />}
    </div>
  );
}

'use client';

// The sign-in: no box, just the DiscoKit logo big in the middle, and under it the way in as
// slabs cut like the ones inside the logo: the orange-red one under its tagline for signing in
// with log (its own sign-in: Google, GitHub or an email code), a black one for the rest.
import Image from 'next/image';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { onboarding } from '~/store/onboardingSlice';
import { signInWithLog } from '~/lib/log';
import { play } from '~/lib/audio';
import { DEMO } from '~/lib/demo/flag';

export default function SignIn() {
  const dispatch = useAppDispatch();
  const { log, reason, error } = useAppSelector((s) => s.onboarding);
  const local = !!log?.local;
  const go = () => {
    play('pick');
    signInWithLog();
  };
  return (
    <div className='ob-front' role='dialog' aria-modal='true' aria-label='Sign in to DiscoKit'>
      <Image className='ob-front-logo' src='/brand/discokit.png' width={2131} height={738} sizes='(max-width: 900px) 86vw, 760px' alt='DiscoKit: intent-based agent framework' priority />
      <p className='ob-slab ob-slab-black ob-front-line'>
        {DEMO
          ? 'Your life, read by 24 skills. This demo plays a made-up player’s: sign in to start.'
          : reason === 'needLog' ? 'The skills need your life to read. Sign in with log first.' : 'Your life, read by 24 skills. Sign in with log to start.'}
      </p>
      {error && <p className='ob-slab ob-slab-black ob-front-error'>The sign-in didn’t finish: {error}</p>}
      <button className='ob-slab ob-slab-red ob-front-go' onClick={go} autoFocus>
        Sign in with log <span aria-hidden>→</span>
      </button>
      <div className='ob-front-more'>
        {local ? (
          <button className='ob-slab ob-slab-black' onClick={() => dispatch(onboarding.show({ step: reason === 'needLog' ? 'ready' : 'shots' }))}>
            log is on this computer: play with it
          </button>
        ) : (
          <a className='ob-slab ob-slab-black' href='https://log.listeningkit.com' target='_blank' rel='noreferrer'>
            Get log
          </a>
        )}
        {reason === 'first' && !local && (
          <button className='ob-slab ob-slab-black' onClick={() => dispatch(onboarding.show({ step: 'shots' }))}>
            Look around first
          </button>
        )}
        {reason === 'needLog' && (
          <button className='ob-slab ob-slab-black' onClick={() => dispatch(onboarding.close())}>
            Not now
          </button>
        )}
      </div>
      <p className='ob-slab ob-slab-black ob-built'>
        Built on
        <a href='https://subq.ai' target='_blank' rel='noreferrer'>
          <Image src='/brand/subq.svg' width={18} height={18} alt='' /> SubQ Savant
        </a>
        and
        <a href='https://log.listeningkit.com' target='_blank' rel='noreferrer'>
          <Image className='ob-built-log' src='/brand/log.svg' width={18} height={18} alt='' /> log
        </a>
      </p>
    </div>
  );
}

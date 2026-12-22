'use client';

// In the demo build, a slab in the corner: this is a made-up player, and where to get your own.
import { DEMO, WEB, REPO_URL } from '~/lib/demo/flag';
import { useAppSelector } from '~/store/hooks';

export default function DemoBadge() {
  // The web version is the demo until you sign in with log.
  const signedIn = useAppSelector((s) => !!s.onboarding.log?.signedIn);
  if (!DEMO && !(WEB && !signedIn)) return null;
  return (
    <a className='ob-slab ob-slab-black ob-demo' href={REPO_URL} target='_blank' rel='noreferrer' title='A made-up player’s life. Get DiscoKit to play your own.'>
      Demo · <span>a made-up life · </span>Get DiscoKit →
    </a>
  );
}

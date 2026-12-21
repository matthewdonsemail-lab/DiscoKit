'use client';

// In the demo build, a slab in the corner: this is a made-up player, and where to get your own.
import { DEMO, REPO_URL } from '~/lib/demo/flag';

export default function DemoBadge() {
  if (!DEMO) return null;
  return (
    <a className='ob-slab ob-slab-black ob-demo' href={REPO_URL} target='_blank' rel='noreferrer' title='A made-up player’s life. Get DiscoKit to play your own.'>
      Demo · a made-up life · Get DiscoKit →
    </a>
  );
}

'use client';

// Behind the sign-in, bottom to top: the game's brown; the skills' cards in three tilted
// rows sliding across, through a lens that bends and splits only the edges (lib/cardLens.ts);
// and the painting (the same cycling canvas as the game, through the thermogram) burning into them.
import { useEffect, useRef, useState } from 'react';
import Prism from '~/components/game/Prism';
import { mountCardLens } from '~/lib/cardLens';

export default function CardDrift() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => (ref.current ? mountCardLens(ref.current, () => setReady(true)) : undefined), []);
  return (
    <div className='ob-drift' aria-hidden>
      <canvas ref={ref} className={`ob-sphere${ready ? ' ready' : ''}`} />
      <Prism lut='/luts/thermograph_orange.cube' />
      <div className='ob-drift-shade' />
    </div>
  );
}

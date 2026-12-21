'use client';

// The painting behind everything (lib/prism.ts), on its own canvas.
import { useEffect, useRef, useState } from 'react';
import { mountPrism } from '~/lib/prism';

// lut: a .cube to grade it through, the thermogram. game: in the game, the heat takes the
// speaker's colour and swells with their voice.
export default function Prism({ lut, game = false }: { lut?: string; game?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => (ref.current ? mountPrism(ref.current, () => setReady(true), { lut, game }) : undefined), [lut, game]);
  return <canvas ref={ref} className={`prism${ready ? ' ready' : ''}`} />;
}

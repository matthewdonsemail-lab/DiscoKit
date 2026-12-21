'use client';

// The check result haze over everything (lib/checkfx.ts), on its own canvas.
import { useEffect, useRef } from 'react';
import { mountCheckFx } from '~/lib/checkfx';

export default function CheckFx() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (ref.current ? mountCheckFx(ref.current) : undefined), []);
  return <canvas ref={ref} className='checkfx' />;
}

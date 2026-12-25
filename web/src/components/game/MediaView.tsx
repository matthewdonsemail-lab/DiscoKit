'use client';

// The pictures, videos and sounds a step came across, small, under what it said. The painting
// behind has the big one (lib/prism.ts, showMedia); tap one to bring it up there again.
import { useEffect, useRef, useState } from 'react';
import type { Media } from '~/lib/mediaPaths';
import { showMedia } from '~/lib/prism';

// Silent, and only going while it's in sight.
function Clip({ src, onGone }: { src: string; onGone: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true; // React leaves the attribute off, and a phone won't start one with sound
    const seen = new IntersectionObserver(([e]) => { if (e!.isIntersecting) v.play().catch(() => {}); else v.pause(); });
    seen.observe(v);
    return () => seen.disconnect();
  }, []);
  return <video ref={ref} src={src} muted loop playsInline preload='metadata' onError={onGone} />;
}

function Small({ m }: { m: Media }) {
  const [gone, setGone] = useState(false);
  if (gone) return null; // it's been moved or deleted since
  const src = `/api/media/${m.id}`;
  return (
    <button type='button' className={`tv-media ${m.kind}`} title={m.name} aria-label={`Show ${m.name} in the painting`} onClick={() => showMedia(m)}>
      <span className='pic'>{m.kind === 'video' ? <Clip src={src} onGone={() => setGone(true)} /> : <img src={src} alt='' loading='lazy' onError={() => setGone(true)} />}</span>
      <span className='name'>{m.name}</span>
    </button>
  );
}

export default function MediaView({ media }: { media: Media[] }) {
  return <div className='tv-medias'>{media.map((m) => <Small key={m.id} m={m} />)}</div>;
}

'use client';

// Whoever is speaking, in the portrait frame over the column's left edge: a skill's
// portrait, or a thought's picture from the Thought Cabinet.
import { useAppSelector } from '~/store/hooks';
import { portrait } from '~/lib/rules';
import { thoughtPicture } from '~/lib/thoughts';
import { optimized } from '~/lib/img';

export default function Portrait() {
  const p = useAppSelector((s) => s.game.portrait);
  if (!p) return null;
  return (
    <div className='portrait'>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className='frame' src={optimized('/assets/images/portraitframe.png', 640)} alt='' />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.id.startsWith('thought:') ? (
        <img className='photo thought' src={optimized(thoughtPicture(p.id.slice(8)))} alt={`The thought ${p.id.slice(8)}`} />
      ) : (
        <img className='photo' src={optimized(portrait(p.id))} alt={`Portrait of ${p.id}`} />
      )}
    </div>
  );
}

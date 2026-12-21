import { PIPS } from '~/lib/rules';

// A die: a 3×3 grid with pips where the face has them.
export default function Die({ n }: { n: number }) {
  return (
    <div className='die'>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[n]?.includes(i) ? 'on' : ''} />
      ))}
    </div>
  );
}

'use client';

// In a thought's panel: how much it gets to speak in the game. Only for the thoughts that
// can speak (the ones your messages turned up, or that you hold).
import { useWeights, WeightSlider } from '~/components/weights/useWeights';

export default function ThoughtWeight({ id }: { id: string }) {
  const { data, set } = useWeights();
  const row = data?.thoughts.find((r) => r.id === id);
  if (!row) return null;
  return (
    <div className='who-speaks one'>
      <h4>How much it speaks</h4>
      <WeightSlider row={row} colour='#7fd0b8' onChange={(w) => set('thoughts', id, w)} />
    </div>
  );
}

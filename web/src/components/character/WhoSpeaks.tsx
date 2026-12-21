'use client';

// Under your skills: how much each one gets to speak in the game, by attribute.
import { ATTR_COLOR } from '~/lib/rules';
import { useWeights, WeightSlider } from '~/components/weights/useWeights';

const ATTRS: [string, string][] = [['int', 'Intellect'], ['psy', 'Psyche'], ['fys', 'Physique'], ['mot', 'Motorics']];

export default function WhoSpeaks() {
  const { data, set, reset, randomize } = useWeights();
  if (!data) return null;
  return (
    <section className='who-speaks'>
      <header>
        <h3>Who speaks</h3>
        <p>How much each skill gets a say: from muted, through as it comes, to a lot. Double-click a slider to put it back.</p>
        <button onClick={() => randomize('skills')} title='Every skill at a random weight'>Randomize</button>
        <button onClick={() => reset('skills')}>Reset all</button>
      </header>
      <div className='groups'>
        {ATTRS.map(([cls, name]) => (
          <div key={cls} className='group'>
            <h4 style={{ color: ATTR_COLOR[cls] }}>{name}</h4>
            {data.skills.filter((r) => r.cls === cls).map((r) => (
              <WeightSlider key={r.id} row={r} colour={ATTR_COLOR[cls]} onChange={(w) => set('skills', r.id, w)} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

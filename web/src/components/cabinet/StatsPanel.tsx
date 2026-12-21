'use client';

// Left: the title card, your four attributes, health and morale, and what your thoughts
// are doing to your skills right now.
import { useAppSelector } from '~/store/hooks';

const ATTRS: [string, string, string][] = [
  ['Intellect', 'INT', '#6cc6ce'],
  ['Psyche', 'PSY', '#705cbb'],
  ['Physique', 'FYS', '#c6496B'],
  ['Motorics', 'MOT', '#E4b934'],
];

function Bar({ label, now, max, color }: { label: string; now: number; max: number; color: string }) {
  return (
    <div className='bar'>
      <div className='bar-label'>
        <span>{label}:</span>
        <span>
          {now} / {max}
        </span>
      </div>
      <div className='bar-cells'>
        {Array.from({ length: max }, (_, i) => (
          <i key={i} style={{ background: i < now ? color : '#3a352f' }} />
        ))}
      </div>
    </div>
  );
}

export default function StatsPanel() {
  const view = useAppSelector((s) => s.cabinet.view);
  if (!view) return <aside className='stats' />;
  return (
    <aside className='stats'>
      <div className='title-card'>Thought Cabinet</div>
      <div className='attrs'>
        {ATTRS.map(([name, short, color], i) => (
          <div key={name} className={`attr${i % 2 ? ' boxed' : ''}`}>
            <b>{view.attributes[name] ?? 1}</b>
            <span style={{ borderBottomColor: color }}>{short}</span>
          </div>
        ))}
      </div>
      <hr />
      <Bar label='Health' now={view.health.now} max={view.health.max} color='#e2662a' />
      <Bar label='Morale' now={view.morale.now} max={view.morale.max} color='#2b8db8' />
      <hr />
      <div className='bonuses'>
        <h4>Bonuses from thoughts:</h4>
        {view.bonuses.length ? (
          view.bonuses.map((b, i) => (
            <p key={i}>
              <span className='skill'>{b.bonus.replace(/^[+-]\d+\s+/, '')}:</span>{' '}
              <span className={b.bonus.startsWith('-') ? 'minus' : 'plus'}>{b.bonus.match(/^[+-]\d+/)?.[0]}</span>
              <span className='why'> · {b.thought}</span>
            </p>
          ))
        ) : (
          <p className='none'>None yet.</p>
        )}
      </div>
    </aside>
  );
}

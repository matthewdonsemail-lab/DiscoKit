'use client';

// The roll: two outlined dice and the banner expanding in, over the painting.
import { useAppSelector } from '~/store/hooks';
import Die from './Die';

export default function RollOverlay() {
  const roll = useAppSelector((s) => s.game.roll);
  if (!roll) return null;
  const c = roll.check;
  return (
    <div key={roll.key} className={`roll ${c.success ? 'win' : 'lose'}${roll.out ? ' out' : ''}`}>
      {roll.glow && <div className='glow' style={{ background: c.success ? '#2f9a5e' : '#be3c1c' }} />}
      <div className='dice'>
        <Die n={c.dice[0]} />
        <Die n={c.dice[1]} />
      </div>
      <div className='banner'>Check {c.success ? 'success' : 'failure'}</div>
      {/* What it added up to, and what it cost or won. */}
      <div className='sum'>
        {c.dice[0]} + {c.dice[1]} + {c.skill} {c.level ?? c.total - c.dice[0] - c.dice[1]} = {c.total} against {c.target}
      </div>
      {c.effect && <div className='effect'>{c.effect}</div>}
    </div>
  );
}

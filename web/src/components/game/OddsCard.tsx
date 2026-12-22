'use client';

// The check card, like the game's: the skill on a painted bar in its attribute's colour,
// your level, the odds, the rule, and the two rolls that always lose and always win.
import { useAppSelector } from '~/store/hooks';
import { isShut } from '~/store/gameSlice';
import { ATTR_COLOR, chance, oddsWord } from '~/lib/rules';
import Die from './Die';

export default function OddsCard() {
  const odds = useAppSelector((s) => s.game.odds);
  if (!odds) return null;
  const o = odds.option;
  const level = o.level ?? 3;
  const p = chance(o.target ?? 10, level);
  const c = ATTR_COLOR[o.cls ?? ''] ?? '#cbc5b7';
  return (
    <div className={`odds ${o.red ? 'red' : 'white'}`} style={{ top: odds.top, left: odds.left }}>
      <div className='head' style={{ '--c': c } as React.CSSProperties}>
        <span>
          {o.skill}: {level}
        </span>
      </div>
      <div className='word' style={{ color: c }}>{oddsWord(p)}</div>
      <div className='pct'>{p}%</div>
      {!!o.odds?.length && (
        <div className='why'>
          {o.odds.map((x) => (
            <p key={`${x.turn}-${x.why}`} className={x.shift < 0 ? 'helps' : 'hurts'}><b>{x.shift < 0 ? '+1' : '−1'}</b> {x.why}</p>
          ))}
        </div>
      )}
      <div className='rule'>
        This is a {o.red ? 'Red' : 'White'} Check.
        <br />
        {o.red ? 'You only get one try.' : isShut(o, level) ? `You failed it at ${o.failedAt}.` : `Fail, and it locks until ${o.skill} is higher.`}
        <br />
        Failing costs 1 {o.cls === 'fys' || o.cls === 'mot' ? 'health' : 'morale'}.
      </div>
      <div className='always'>
        <div><div className='pair'><Die n={1} /><Die n={1} /></div>Always loses</div>
        <div><div className='pair'><Die n={6} /><Die n={6} /></div>Always wins</div>
      </div>
      <div className='math'>
        {o.difficulty} {o.target}
      </div>
    </div>
  );
}

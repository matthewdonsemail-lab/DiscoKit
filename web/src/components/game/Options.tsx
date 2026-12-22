'use client';

// Your options, numbered like the game; skill checks show their odds card on hover.
import { useAppDispatch, useAppSelector, useAppStore } from '~/store/hooks';
import { game, isShut, type Option } from '~/store/gameSlice';
import { play } from '~/lib/audio';
import { runTurn } from '~/lib/turn';

export default function Options({ columnRef }: { columnRef: React.RefObject<HTMLDivElement | null> }) {
  const options = useAppSelector((s) => s.game.options);
  const busy = useAppSelector((s) => s.game.busy);
  const levels = useAppSelector((s) => s.character.stats?.levels);
  const dispatch = useAppDispatch();
  const store = useAppStore();
  if (!options.length) return null;

  // Your level now, not when the option was written.
  const levelOf = (o: Option) => levels?.[o.id ?? ''] ?? o.level ?? 3;
  const hover = (o: Option, el: HTMLElement) => {
    play('hover');
    if (!o.skill) return;
    // Beside the column on its left, like the game; over the column's edge when there's no room.
    const col = columnRef.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    dispatch(game.showOdds({ option: { ...o, level: levelOf(o) }, left: Math.max(8, (col?.left ?? 0) - 236), top: Math.max(12, Math.min(innerHeight - 330, r.top - 120)) }));
  };
  const pick = (o: Option) => {
    dispatch(game.showOdds(null));
    // Locked: straight to that skill, where a point opens it again.
    if (isShut(o, levelOf(o))) {
      play('passiveFail');
      dispatch(game.focusSkill(o.id ?? null));
      return void dispatch(game.openPanel('character'));
    }
    play('pick');
    if (!busy) runTurn(store, { option: o });
  };

  return (
    <div className='options'>
      {options.map((o, i) => (
        <p
          key={`${i}-${o.text}`}
          className={`choice${o.skill ? (isShut(o, levelOf(o)) ? ' shut' : o.red ? ' red' : ' white') : ''}`}
          onMouseEnter={(e) => hover(o, e.currentTarget)}
          onMouseLeave={() => dispatch(game.showOdds(null))}
        >
          <a onClick={() => pick(o)} data-option={i + 1}>
            <span className='n'>{i + 1}. - </span>
            {o.skill && (
              <span className={o.cls}>
                [{o.skill} - {o.difficulty} {o.target}]{' '}
              </span>
            )}
            {o.text}
            {o.failedAt != null && <em>{isShut(o, levelOf(o)) ? `Locked: raise ${o.skill} above ${o.failedAt} to try again` : `You failed this at ${o.failedAt}; you can try again now`}</em>}
          </a>
        </p>
      ))}
    </div>
  );
}

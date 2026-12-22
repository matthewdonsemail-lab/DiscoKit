'use client';

// Your options, numbered like the game; skill checks show their odds card on hover.
import { useRef } from 'react';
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
  // With no mouse to point with, the first tap on a check shows its odds and the second takes it.
  const shown = useRef<string | null>(null);
  if (!options.length) return null;

  // Your level now, not when the option was written.
  const levelOf = (o: Option) => levels?.[o.id ?? ''] ?? o.level ?? 3;
  const hover = (o: Option, el: HTMLElement) => {
    play('hover');
    if (!o.skill) return;
    // Beside the column on its left, like the game; over the column's edge when there's no room.
    const col = columnRef.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    // On a phone, over the option (or under it, near the top), so you can still read and tap it.
    if (innerWidth < 700) return void dispatch(game.showOdds({ option: { ...o, level: levelOf(o) }, left: (innerWidth - 226) / 2, top: r.top > 390 ? r.top - 380 : r.bottom + 16 }));
    dispatch(game.showOdds({ option: { ...o, level: levelOf(o) }, left: Math.max(8, (col?.left ?? 0) - 236), top: Math.max(12, Math.min(innerHeight - 330, r.top - 120)) }));
  };
  const pick = (o: Option, el: HTMLElement) => {
    if (o.skill && !isShut(o, levelOf(o)) && matchMedia('(hover: none)').matches && shown.current !== o.text) {
      shown.current = o.text;
      return hover(o, el);
    }
    shown.current = null;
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
          <a onClick={(e) => pick(o, e.currentTarget)} data-option={i + 1}>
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

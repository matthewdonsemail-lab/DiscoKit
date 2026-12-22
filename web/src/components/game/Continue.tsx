'use client';

// CONTINUE, under the line just said. Greyed, saying what it waits on, until what comes next
// is ready; pressed before that, it shakes its head.
import { useEffect, useRef } from 'react';
import { useAppSelector } from '~/store/hooks';
import { skip, AUTO_AFTER } from '~/lib/turn';
import { portrait } from '~/lib/rules';
import { thoughtPicture } from '~/lib/thoughts';

const PRESS = 70; // ms it stays down on a phone before the line moves on, so the press is seen

export default function Continue() {
  const wait = useAppSelector((s) => s.game.continueWait);
  const autoAt = useAppSelector((s) => s.game.autoAt);
  const going = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (going.current) clearTimeout(going.current); }, []);
  const press = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.stopPropagation();
    if (going.current) return; // a second tap doesn't skip the next line too
    const on = e.currentTarget;
    if (wait) return void on.animate([{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    if (!matchMedia('(hover: none)').matches) return void skip(true);
    on.classList.add('pressed');
    going.current = setTimeout(() => {
      going.current = null;
      on.classList.remove('pressed');
      skip(true);
    }, PRESS);
  };
  return (
    <div className={`options continue${wait ? ' waiting' : ''}`}>
      <p className='choice'>
        <a onClick={press} aria-disabled={!!wait}>
          {!wait && autoAt != null && <span key={autoAt} className='countdown' style={{ animationDuration: `${AUTO_AFTER}ms` }} />}
          {/* That fades out and CONTINUE fades in. */}
          <span key={wait ? 'wait' : 'go'} className='label'>
            {wait ? (
              <>
                {wait.id && <img className='who' src={wait.id.startsWith('thought:') ? thoughtPicture(wait.id.slice(8)) : portrait(wait.id)} alt='' />}
                <span className='on-what'>{wait.text}</span>
              </>
            ) : (
              'Continue'
            )}
          </span>
          <input type='checkbox' className='native-tap' ref={(el) => el?.setAttribute('switch', '')} tabIndex={-1} aria-hidden='true' />
        </a>
      </p>
    </div>
  );
}

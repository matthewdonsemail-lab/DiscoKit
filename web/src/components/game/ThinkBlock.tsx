'use client';

// While a turn is written: text only. The status line says what's happening (who steps
// forward, what's being looked up right now, who's finding the words); under it the
// lookups already done, ticked off; then a quieter line saying what the turn is really
// doing (matching, searching, looking up, SubQ writing), with the seconds counting.
import { useEffect, useState } from 'react';
import { useAppSelector } from '~/store/hooks';
import { ATTR_COLOR } from '~/lib/rules';


export default function ThinkBlock() {
  const think = useAppSelector((s) => s.game.think);
  // While CONTINUE waits on you, there's nothing to report: you're reading.
  const waiting = useAppSelector((s) => s.game.continue);
  const [since, setSince] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const busy = !!think;

  // A new turn starts the clock again.
  useEffect(() => {
    if (busy) {
      setSince(Date.now());
    }
  }, [busy]);
  // The seconds tick.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(t);
  }, [busy]);

  if (!think || waiting) return null;
  const cls = `think${think.writing ? ' writing' : ''}${think.voicing ? ' voicing' : ''}`;
  const seconds = Math.max(0, Math.round((now - since) / 1000));
  return (
    <div className={cls}>
      <span className='row'>
        <i className='spin' />
        <span className='stage' key={think.stageKey}>
          {think.stage.map((s, i) => (s.cls ? <span key={i} className={s.cls}>{s.text}</span> : <span key={i}>{s.text}</span>))}
        </span>
      </span>
      {!think.spoke && (think.tools ?? []).length > 1 && (
        <span className='steps'>
          {(think.tools ?? []).slice(0, -1).slice(-4).map((c) => (
            <span key={c.id} className='step-done'>
              <i>✓</i> {c.doing || 'Looked something up'}
            </span>
          ))}
        </span>
      )}
      {think.phase && !think.voicing && !think.spoke && (
        <span className='weighing' key={think.phase}>
          {think.phase}
          <span className='secs'>{seconds}s</span>
        </span>
      )}
    </div>
  );
}

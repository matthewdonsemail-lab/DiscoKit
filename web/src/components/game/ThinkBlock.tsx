'use client';

// While a turn is written: text only. The status line says what's happening (who steps
// forward, who's finding the words); under it each thing being looked up, as it happens
// (Steps.tsx), or a quieter line saying what the turn is really doing (matching, searching,
// SubQ writing), with the seconds counting.
import { useEffect, useState } from 'react';
import { useAppSelector } from '~/store/hooks';
import { Looking } from './Steps';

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
  const steps = think.spoke ? [] : think.tools.slice(think.planned);
  const seconds = Math.max(0, Math.round((now - since) / 1000));
  return (
    <div className={cls}>
      <span className='row'>
        <i className='spin' />
        <span className='stage' key={think.stageKey}>
          {think.stage.map((s, i) => (s.cls ? <span key={i} className={s.cls}>{s.text}</span> : <span key={i}>{s.text}</span>))}
        </span>
      </span>
      {steps.length > 0 && <Looking calls={steps} now={`${think.phase ?? 'Reading what came back'}…`} />}
      {think.phase && !steps.length && !think.voicing && !think.spoke && (
        <span className='weighing' key={think.phase}>
          {think.phase}
          <span className='secs'>{seconds}s</span>
        </span>
      )}
    </div>
  );
}

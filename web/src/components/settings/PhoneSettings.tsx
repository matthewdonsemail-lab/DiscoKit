'use client';

// Settings, "Your phone": a code to scan, and the game is on the phone, still running here.
import { useCallback, useEffect, useState } from 'react';
import { Bone } from '~/components/game/Bone';
import { play } from '~/lib/audio';
import { qr } from '~/lib/qr';
import type { PhoneStatus } from '~/server/phone';

function Code({ link }: { link: string }) {
  const m = qr(link);
  const d = m.flatMap((row, r) => row.map((on, c) => (on ? `M${c + 4} ${r + 4}h1v1h-1z` : ''))).join('');
  return (
    <svg className='qr' viewBox={`0 0 ${m.length + 8} ${m.length + 8}`} shapeRendering='crispEdges' role='img' aria-label='Scan with your phone’s camera'>
      <rect width='100%' height='100%' fill='#fff' />
      <path d={d} fill='#000' />
    </svg>
  );
}

export default function PhoneSettings() {
  const [s, setS] = useState<PhoneStatus | null>(); // undefined: not heard yet
  const [error, setError] = useState('');
  const look = useCallback(() => fetch('/api/phone').then((r) => (r.ok ? r.json() : null)).then(setS).catch(() => setS((s) => s ?? null)), []);
  useEffect(() => {
    void look();
    const t = setInterval(look, 2500); // the code goes once it's been scanned
    return () => clearInterval(t);
  }, [look]);
  const act = async (action: 'start' | 'stop' | 'forget') => {
    play('hover');
    const r = await fetch('/api/phone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).then((x) => x.json()).catch(() => ({ error: 'It didn’t answer' }));
    setError(r.error ?? '');
    if (!r.error) setS(r);
  };
  if (s === undefined)
    return (
      <section style={{ '--i': 5 } as React.CSSProperties} role='status' aria-label='Loading'>
        <h3>Your phone</h3>
        <div className='row'><span className='name'>Play on your phone<small><Bone w='16em' /></small></span><Bone w='130px' h='34px' /></div>
      </section>
    );
  if (!s) return null; // on the phone itself, or no server
  const how = !s.on
    ? 'Play on your phone while it all runs on this computer.'
    : s.link
      ? 'Put your phone on the same Wi-Fi and scan this with its camera. It warns you the connection isn’t private, because this computer made its own certificate: tap Show Details, then visit this website. That signs you in. The code works once, for ten minutes.'
      : s.phones
        ? `${s.phones === 1 ? 'One phone is' : `${s.phones} phones are`} connected. This computer has to stay on and awake.`
        : 'On. Show a code to connect a phone.';
  return (
    <section style={{ '--i': 5 } as React.CSSProperties}>
      <h3>Your phone</h3>
      <div className='row'>
        <span className='name'>
          Play on your phone
          <small>{error || how}</small>
        </span>
        <span className='acts'>
          {!s.link && <button className='act' onClick={() => act('start')}>Show the code</button>}
          {s.on && <button className='act' onClick={() => act('stop')}>Turn off</button>}
          {s.phones > 0 && <button className='act' onClick={() => act('forget')}>Disconnect phones</button>}
        </span>
      </div>
      {s.link && <Code link={s.link} />}
    </section>
  );
}

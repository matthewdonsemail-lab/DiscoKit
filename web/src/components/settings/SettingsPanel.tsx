'use client';

// Settings, over the game: the sound (volume, ambience, effects, on or off) and the thread
// you're in. Each choice is picked the way the character panel picks OVERVIEW / INFO.
import { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector, useAppStore } from '~/store/hooks';
import { onboarding } from '~/store/onboardingSlice';
import { refreshLog, signInWithLog, signOutOfLog } from '~/lib/log';
import { Ask } from '~/components/game/Card';
import { Bone } from '~/components/game/Bone';
import EnvSettings from './EnvSettings';
import MusicFolder from './MusicFolder';
import PhoneSettings from './PhoneSettings';
import { STATIC_SITE } from '~/lib/demo/flag';
import { settings } from '~/store/settingsSlice';
import { play } from '~/lib/audio';
import type { Volumes } from '~/lib/audio';

const SLIDERS: [keyof Volumes, string, string][] = [
  ['master', 'Volume', 'Everything you hear'],
  ['ambience', 'Ambience', 'The room around you'],
  ['effects', 'Effects', 'Checks, picks and the interface'],
  // The website has no music folder to play from.
  ...(STATIC_SITE ? [] : [['music', 'Music', 'The songs in data/music; the painting moves with them'] as [keyof Volumes, string, string]]),
];

// Two or more choices, the chosen one white on black: OVERVIEW / INFO.
export function Pick<T extends string>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <span className='pick'>
      {options.map(([v, label], i) => (
        <span key={v}>
          {i > 0 && <i>/</i>}
          {v === value ? <b>{label}</b> : <button onClick={() => onPick(v)}>{label}</button>}
        </span>
      ))}
    </span>
  );
}

export default function SettingsPanel({ onClose, leaving = false }: { onClose: () => void; leaving?: boolean }) {
  const { volumes, muted, pace } = useAppSelector((s) => s.settings);
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const log = useAppSelector((s) => s.onboarding.log);
  const [asked, setAsked] = useState(false);
  useEffect(() => void refreshLog(store).finally(() => setAsked(true)), [store]);
  const [asking, setAsking] = useState(false);
  const restart = async () => {
    play('restart');
    await fetch('/api/session/new', { method: 'POST' });
    location.reload();
  };
  return (
    <>
    {asking && <Ask title='Start again?' body='This thread closes and a new one opens. The old one is kept: it stays in your threads.' yes='Start again' onYes={restart} onNo={() => setAsking(false)} />}
    <div className={`panel-screen settings-screen${leaving ? ' leaving' : ''}`}>
      <button className='panel-x' onClick={onClose} title='Close (Esc)' aria-label='Close'>
        ✕
      </button>
      <div className='settings'>
        <h2>Settings</h2>
        <section style={{ '--i': 0 } as React.CSSProperties}>
          <h3>
            Sound
            <Pick
              value={muted ? 'off' : 'on'}
              options={[['on', 'On'], ['off', 'Off']]}
              onPick={(v) => {
                if ((v === 'off') !== muted) dispatch(settings.toggleMute());
                if (v === 'on') play('hover');
              }}
            />
          </h3>
          {SLIDERS.map(([k, label, note], i) => (
            <label key={k} className={muted ? 'muted' : ''} style={{ '--i': i + 1, '--v': volumes[k] } as React.CSSProperties}>
              <span className='name'>
                {label}
                <small>{note}</small>
              </span>
              <input type='range' min={0} max={1} step={0.01} value={volumes[k]} onChange={(e) => dispatch(settings.setVolume({ which: k, value: Number(e.target.value) }))} onPointerUp={() => k !== 'ambience' && k !== 'music' && play('hover')} />
              <span className='value'>{Math.round(volumes[k] * 100)}</span>
            </label>
          ))}
          {!STATIC_SITE && <MusicFolder />}
          <div className='row'>
            <span className='name'>
              Pace
              <small>{pace === 'continue' ? 'Each line waits on CONTINUE, like the game.' : pace === 'auto' ? 'Each line waits on CONTINUE, then moves on by itself 7 seconds after its voice ends.' : 'The lines play straight through.'}</small>
            </span>
            <Pick value={pace} options={[['continue', 'Continue'], ['auto', 'Auto'], ['flow', 'Flow']]} onPick={(v) => { dispatch(settings.setPace(v)); play('hover'); }} />
          </div>
        </section>
        <section style={{ '--i': 4 } as React.CSSProperties}>
          <h3>Your life</h3>
          <div className='row'>
            <span className='name'>
              log
              <small>
                {!log && !asked ? <Bone w='15em' /> : log?.mode === 'local'
                  ? 'Read from log on this computer.'
                  : log?.mode === 'hosted'
                    ? 'Signed in with log: each turn searches your messages.'
                    : 'Not connected. Sign in with log, or install it on this computer.'}
              </small>
            </span>
            {!log && !asked ? null : log?.signedIn ? (
              <button className='act' onClick={() => signOutOfLog(store)}>
                Sign out
              </button>
            ) : log?.mode !== 'local' ? (
              <button className='act' onClick={signInWithLog}>
                Sign in with log
              </button>
            ) : null}
          </div>
          <div className='row'>
            <span className='name'>
              The way in
              <small>See the three shots and the tour of the screen again.</small>
            </span>
            <button
              className='act'
              onClick={() => {
                onClose();
                dispatch(onboarding.show({ step: 'shots', reason: 'first' }));
              }}
            >
              Show again
            </button>
          </div>
        </section>
        {!STATIC_SITE && <PhoneSettings />}
        <section className='env-section' style={{ '--i': 5 } as React.CSSProperties}>
          <h3>Environment</h3>
          <EnvSettings />
        </section>
        <section style={{ '--i': 6 } as React.CSSProperties}>
          <h3>Thread</h3>
          <div className='row'>
            <span className='name'>
              Restart
              <small>Close this thread and start again from scratch. It stays in life.db.</small>
            </span>
            <button className='act' onClick={() => { play('hover'); setAsking(true); }}>
              Restart
            </button>
          </div>
        </section>
      </div>
    </div>
    </>
  );
}

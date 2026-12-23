'use client';

// Settings › Environment: the keys and choices kept in .env.local, changed from here. A
// secret only ever shows as set or not; typing replaces it, Clear removes it.
import { useEffect, useState } from 'react';
import { Bone } from '~/components/game/Bone';
import { play } from '~/lib/audio';

type Setting = { key: string; label: string; note: string; secret: boolean; choices?: string[]; restart?: boolean };
type Value = { key: string; set: boolean; value: string | null };
type Reply = { settings: Setting[]; values: Value[] } | { error: string };

async function call(body?: { changes: Record<string, string> }): Promise<Reply> {
  const res = await fetch('/api/env', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  return res.json() as Promise<Reply>;
}

export default function EnvSettings() {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);
  const take = (r: Reply) => {
    if ('error' in r) return setNote(r.error);
    setSettings(r.settings);
    setValues(Object.fromEntries(r.values.map((v) => [v.key, v])));
  };
  useEffect(() => {
    call().then(take).catch(() => setNote('The settings could not be read'));
  }, []);

  const changed = Object.keys(draft).length > 0;
  const save = async () => {
    const r = await call({ changes: draft });
    take(r);
    if ('error' in r) return;
    play('pick');
    const restart = settings.some((s) => s.restart && s.key in draft);
    setDraft({});
    setNote(restart ? 'Saved to .env.local. Restart DiscoKit for your name and handles to take effect.' : 'Saved to .env.local.');
  };
  const set = (key: string, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  return (
    <>
      {!settings.length && !note && [24, 38, 30, 44].map((w) => (
        <div key={w} className='row env' role='status' aria-label='Loading'>
          <span className='name'><Bone w={w} /><small><Bone w={w + 40} /></small></span>
          <Bone h='30px' />
        </div>
      ))}
      {settings.map((s) => {
        const v = values[s.key];
        const current = s.key in draft ? draft[s.key] : (v?.value ?? '');
        return (
          <div key={s.key} className='row env'>
            <span className='name'>
              {s.label}
              <small>
                {s.note}
                {s.secret && <> {v?.set ? 'Set.' : 'Not set.'}</>}
              </small>
            </span>
            <span className='env-input'>
              {s.choices ? (
                <span className='pick'>
                  {s.choices.map((c, i) => (
                    <span key={c}>
                      {i > 0 && <i>/</i>}
                      {(current || s.choices![0]) === c ? <b>{c}</b> : <button onClick={() => set(s.key, c)}>{c}</button>}
                    </span>
                  ))}
                </span>
              ) : (
                <>
                  <input
                    type={s.secret ? 'password' : 'text'}
                    value={s.secret ? (draft[s.key] ?? '') : current}
                    placeholder={s.secret ? (v?.set ? '•••••••• (type to replace)' : 'Paste it here') : ''}
                    autoComplete='off'
                    spellCheck={false}
                    onChange={(e) => set(s.key, e.target.value)}
                  />
                  {s.secret && v?.set && !(s.key in draft) && (
                    <button className='env-clear' onClick={() => set(s.key, '')} title={`Remove the ${s.label} from .env.local`}>
                      Clear
                    </button>
                  )}
                </>
              )}
            </span>
          </div>
        );
      })}
      <div className='row env-save'>
        <span className='name'>
          <small>{note ?? 'Kept in .env.local on this computer, never committed.'}</small>
        </span>
        <button className='act' onClick={save} disabled={!changed}>
          Save
        </button>
      </div>
    </>
  );
}

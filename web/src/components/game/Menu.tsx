'use client';

// The menu, bottom left, out of the way until the mouse finds it: your threads (back to an
// old one, or a new one), the Thought Cabinet, your character and settings, picked the way
// the character panel picks OVERVIEW / INFO. The sound lives in settings.
import { useState } from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { game, type Panel } from '~/store/gameSlice';
import { play } from '~/lib/audio';
import { Bone } from './Bone';
import Card from './Card';

type Thread = { id: number; startedAt: string; lastAt: string; lines: number; title: string; last: string; open: boolean };

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

const PANELS: [Exclude<Panel, null>, string, string][] = [
  ['cabinet', 'Thought Cabinet', 'Your thoughts (T)'],
  ['character', 'Character', 'Your character sheet (C)'],
  ['journal', 'Journal', 'Your tasks, white checks and case notes (J)'],
  ['settings', 'Settings', 'Sound, and the thread you are in'],
];

export default function Menu() {
  const panel = useAppSelector((s) => s.game.panel);
  const dispatch = useAppDispatch();
  const [threads, setThreads] = useState<Thread[] | null>(null); // null: still being read
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const toggleThreads = async () => {
    play('hover');
    if (open) return close();
    setOpen(true);
    setThreads(await fetch('/api/threads').then((r) => r.json()).catch(() => []));
  };
  const newThread = async () => {
    play('restart');
    await fetch('/api/threads', { method: 'POST' });
    location.reload();
  };
  const openThread = async (t: Thread) => {
    if (t.open) return close();
    play('restart');
    await fetch('/api/threads/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id }) });
    location.reload();
  };
  const item = (on: boolean, label: string, title: string, onClick: () => void) =>
    on ? (
      <b title={title} onClick={onClick}>
        {label}
      </b>
    ) : (
      <button title={title} onClick={onClick}>
        {label}
      </button>
    );
  return (
    <>
    {open && (
      <Card title='Threads' className='threads-card' onClose={close}>
        <ol className='threads' aria-busy={!threads}>
          {!threads && [62, 84, 48, 73].map((w) => <li key={w} className='waiting'><b><Bone w={w} /></b><span><Bone w={38} /></span></li>)}
          {threads?.map((t) => (
            <li key={t.id}>
              <button className={t.open ? 'open' : ''} data-first={t.open || undefined} onClick={() => openThread(t)} title={t.open ? 'The thread you are in' : 'Go back to this thread'}>
                <b>{clip(t.title, 70)}</b>
                <span>
                  {when(t.lastAt)} · {t.lines} lines{t.open ? ' · here now' : ''}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <button className='card-go' onClick={newThread} title='Start a new thread; this one is kept to come back to'>
          New thread
        </button>
      </Card>
    )}
    <div className='menu'>
      <nav className='pick'>
        {item(open, 'Threads', 'Your threads: go back to one, or start a new one', toggleThreads)}
        {PANELS.map(([p, label, title]) => (
          <span key={p}>
            <i>/</i>
            {item(panel === p, label, title, () => {
              play('hover');
              dispatch(game.openPanel(panel === p ? null : p));
            })}
          </span>
        ))}
      </nav>
    </div>
    </>
  );
}

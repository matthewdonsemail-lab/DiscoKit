'use client';

// The game's bottom bar (laid out from footage of it): the character sheet's six cards, the
// journal, the Thought Cabinet, settings and the controls on a strip of film, an orange dot on
// what's got something new; how full the context is; and on the plate at the end, where the
// game keeps its clock, your experience and the skill points you have to spend. It runs along
// the foot of the painting, and the same bar right across under your character, the journal
// and the Thought Cabinet. Settings has the whole window to itself.
import { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { game, type ContextInfo, type Panel } from '~/store/gameSlice';
import Diamonds from '~/components/character/Diamonds';
import { Bone } from './Bone';
import { Notebook, SixCards } from './Notices';

// The Thought Cabinet's: a head in a diamond.
const Head = () => (
  <svg viewBox='0 0 176 164' fill='none' stroke='currentColor' strokeWidth='7' strokeLinejoin='round' aria-hidden>
    <path d='M88 5l78 77-78 77-78-77z' />
    <path d='M66 122c0-14-18-24-18-48a40 40 0 0 1 80 0c0 24-18 34-18 48' />
  </svg>
);

// The controls: a keyboard, in the same line as the others.
const Keyboard = () => (
  <svg viewBox='0 0 176 164' fill='none' stroke='currentColor' strokeWidth='7' strokeLinecap='round' aria-hidden>
    <rect x='5' y='32' width='166' height='100' rx='10' />
    <path d='M34 62h.1M61 62h.1M88 62h.1M115 62h.1M142 62h.1M34 84h.1M61 84h.1M88 84h.1M115 84h.1M142 84h.1' strokeWidth='11' />
    <path d='M56 108h64' />
  </svg>
);

// Settings: a cog.
const Cog = () => (
  <svg viewBox='0 0 176 164' fill='none' stroke='currentColor' strokeWidth='7' strokeLinejoin='round' aria-hidden>
    <circle cx='88' cy='82' r='52' />
    <circle cx='88' cy='82' r='21' />
    <path d='M88 30V8M88 134v22M140 82h22M36 82H14M125 45l15-15M51 119l-15 15M125 119l15 15M51 45L36 30' strokeWidth='15' />
  </svg>
);

const SCREENS: { p: 'character' | 'journal' | 'cabinet' | 'settings'; name: string; key: string; Icon: () => React.ReactNode }[] = [
  { p: 'character', name: 'Character sheet', key: 'C', Icon: SixCards },
  { p: 'journal', name: 'Journal', key: 'J', Icon: Notebook },
  { p: 'cabinet', name: 'Thought Cabinet', key: 'T', Icon: Head },
  { p: 'settings', name: 'Settings', key: '', Icon: Cog },
];

export default function Hud() {
  const dispatch = useAppDispatch();
  const panel = useAppSelector((s) => s.game.panel);
  const newTask = useAppSelector((s) => s.game.newTask);
  const stats = useAppSelector((s) => s.character.stats);
  const ctx = useAppSelector((s) => s.game.context);
  const reading = useAppSelector((s) => s.game.loading) && !stats; // your character, still on its way
  // How full the context is, on load; after that each turn sends it.
  const [noCtx, setNoCtx] = useState(false);
  useEffect(() => {
    fetch('/api/context').then((r) => (r.ok ? r.json() : Promise.reject(new Error('context')))).then((c) => dispatch(game.setContext(c))).catch(() => setNoCtx(true));
  }, [dispatch]);
  const p = stats?.progress;
  const unset = !!stats?.sheet && !stats.sheet.begun;
  const points = p?.available ?? 0;
  const dot = { character: unset || points > 0, journal: newTask, cabinet: !!stats?.cabinet?.some((t) => t.state === 'gained'), settings: false };
  const toggle = (to: Panel) => dispatch(game.openPanel(panel === to ? null : to)); // Game.tsx sounds it
  return (
    <nav className={panel ? 'hud wide' : 'hud'} aria-label='Screens'>
      <div className='film'>
        {SCREENS.map(({ p: to, name, key, Icon }) => (
          <button key={to} className={`${panel === to ? 'on' : ''}${dot[to] ? ' new' : ''}`} aria-pressed={panel === to} aria-label={name} title={panel === to ? 'Back to the game (Esc)' : key ? `${name} (${key})` : name} onClick={() => toggle(to)}>
            <Icon />
          </button>
        ))}
        <button aria-label='Controls' title='Controls (Ctrl K)' onClick={() => dispatch(game.showKeys(true))}>
          <Keyboard />
        </button>
      </div>
      {ctx ? <ContextMeter c={ctx} /> : !noCtx && <ContextWaiting />}
      <button className='plate' onClick={() => toggle('character')} title={unset ? 'Set who you start as (C)' : 'Your experience: every 100 is a skill point (C)'}>
        <span className='xp'>{reading ? <Bone w='1.1em' h='.72em' /> : p ? String(p.into).padStart(2, '0') : '--'}<small>/{p?.next ?? 100} XP</small></span>
        <span className='points'>
          {reading ? <Bone w='6em' /> : unset ? 'Set your character' : points ? <>{points > 6 ? <>{points} <Diamonds filled={1} of={1} /></> : <Diamonds filled={points} of={points} />} to spend</> : 'Experience'}
        </span>
      </button>
    </nav>
  );
}

// The thread as SubQ reads it, and how near its older lines are to being summarised.
const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${Math.round(n / 1000)}k` : `${(n / 1000).toFixed(1)}k`);
const ContextWaiting = () => (
  <div className='ctx' role='status' aria-label='Loading'>
    <span className='xp'><Bone w='2.6em' h='.72em' /></span>
    <span className='gauge'><i style={{ width: 0 }} /></span>
    <span>Context</span>
    <span className='sent'><Bone w='9em' /></span>
  </div>
);
function ContextMeter({ c }: { c: ContextInfo }) {
  const used = Math.min(1, c.turns / c.compactAt);
  const title = `Sent to SubQ each turn: ${c.fixed.toLocaleString()} fixed (your conversations and the skills' lines)${c.summary ? ` + ${c.summary.toLocaleString()} summary of ${c.compacted} earlier lines` : ''} + ${c.turns.toLocaleString()} for this thread's last ${c.turnCount} lines, word for word.${c.lastPrompt ? ` Last turn's biggest request: ${c.lastPrompt.toLocaleString()}.` : ''} Past ${c.compactAt.toLocaleString()} tokens the older lines are folded into the summary, after the turn.`;
  return (
    <div className={`ctx${used > 0.85 ? ' near' : ''}`} title={title}>
      <span className='xp'>{k(c.turns)}<small>/{k(c.compactAt)}</small></span>
      <span className='gauge'><i style={{ width: `${used * 100}%` }} /></span>
      <span>Context</span>
      <span className='sent'>{c.compacted > 0 ? `${c.compacted} lines summarised` : `${k(c.total)} sent each turn`}</span>
    </div>
  );
}

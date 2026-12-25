'use client';

// What's being done, as it's done: the thinking tree (Lines.tsx, PlanTree) while it's still
// growing. Each step drops in under the last the moment it starts, turning until its answer is
// back, then ticked with how long it took. What it ran and what came back are laid out under it
// (ToolView.tsx), a few lines of each until it's opened. The thinking
// before a turn is one branch; every voice that goes off to do something has a branch of its own,
// which folds up once it's back. They're never held behind CONTINUE.
import { useEffect, useState } from 'react';
import type { PlanWho, ToolCall } from '~/store/gameSlice';
import { portrait } from '~/lib/rules';
import { thoughtPicture } from '~/lib/thoughts';
import ToolView from './ToolView';

const KEEP = 5; // steps shown of a branch still going: the newest ones

const time = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`);
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
// It was refused or it broke: not ticked.
const missed = (c: ToolCall) => /^(not run|not sent|refused|failed|error)\b/i.test(c.result ?? '');

// The seconds, counting.
function Since({ from }: { from: number }) {
  const [now, setNow] = useState(from);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  return now - from >= 1000 ? <span className='took'>{time(now - from)}</span> : null;
}

// What was said about the work while it was being done: the steps under it are the doing of it.
function Told({ call }: { call: ToolCall }) {
  const who = call.said === true ? null : call.said;
  return (
    <li className='leaf told'>
      {who && <img src={portrait(who.id)} alt='' />}
      <span>{who && <b className={who.cls}>{who.name}</b>}{call.doing}</span>
    </li>
  );
}
const doneIn = (calls: ToolCall[]) => calls.filter((c) => !c.said).length;

export function Step({ call, live = false }: { call: ToolCall; live?: boolean }) {
  const [open, setOpen] = useState(false);
  if (call.said) return <Told call={call} />;
  const going = live && call.result == null;
  return (
    <li className={`leaf call${going ? ' going' : ''}${missed(call) ? ' missed' : ''}`}>
      <button type='button' className='head' aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className='did'>{upper(call.doing || call.what)}{going && '…'}</span>
        {going && call.at ? <Since from={call.at} /> : (call.ms ?? 0) >= 1000 && <span className='took'>{time(call.ms!)}</span>}
      </button>
      <ToolView call={call} open={open} onOpen={() => setOpen(!open)} />
    </li>
  );
}

// A branch's steps. now: what it's at between steps, while it's still going.
function Steps({ calls, live, now }: { calls: ToolCall[]; live: boolean; now?: string }) {
  const [all, setAll] = useState(false);
  // The newest few, and the last thing said about them however long ago that was.
  const cut = live && !all ? Math.max(0, calls.length - KEEP) : 0;
  const said = calls.slice(0, cut).findLast((c) => c.said);
  const before = doneIn(calls.slice(0, cut));
  return (
    <ul>
      {before > 0 && <li className='leaf'><button className='before' onClick={() => setAll(true)}>{before} more before this</button></li>}
      {said && !calls.slice(cut).some((c) => c.said) && <Step key={said.id} call={said} />}
      {calls.slice(cut).map((c) => <Step key={c.id} call={c} live={live} />)}
      {live && now && calls.every((c) => c.result != null) && <li className='leaf call going'><span className='now'>{now}</span></li>}
    </ul>
  );
}

// The lookups before anyone speaks. now: while it's still going; without it, they're the ones
// done before you spoke up, folded above what you said.
export function Looking({ calls, now, className = '', style }: { calls: ToolCall[]; now?: string; className?: string; style?: React.CSSProperties }) {
  if (!calls.length) return null;
  return (
    <details className={`ptree steps ${className}`} open={now != null} style={style}>
      <summary><span className='tw' />Thinking it through{doneIn(calls) > 0 && <span className='count'>{plural(doneIn(calls), 'step')}</span>}</summary>
      <Steps calls={calls} live={now != null} now={now} />
    </details>
  );
}

export type VoiceStep = ToolCall & { who: PlanWho };

// The voices that went off to do something. back: the ones that are done. live: the turn is on.
export function AtWork({ jobs, back = [], live = false, className = '', style }: { jobs: VoiceStep[]; back?: string[]; live?: boolean; className?: string; style?: React.CSSProperties }) {
  if (!jobs.length) return null;
  const voices = [...new Map(jobs.map((j) => [j.who.id, j.who])).values()];
  const working = live ? voices.filter((v) => !back.includes(v.id)) : [];
  return (
    <details className={`ptree steps ${className}`} open={live} style={style}>
      <summary>
        <span className='tw' />{working.length ? 'Working on it now' : 'What the voices did'}
        <span className='count'>{voices.length > 1 ? `${plural(voices.length, 'voice')}, ` : ''}{plural(doneIn(jobs), 'step')}</span>
      </summary>
      <ul>
        {voices.map((v) => {
          const calls = jobs.filter((j) => j.who.id === v.id);
          const on = working.includes(v);
          const spent = calls.reduce((n, c) => n + (c.ms ?? 0), 0);
          return (
            <li key={v.id} className={`voice-branch${on ? ' on' : ''}`}>
              <details open={on || !live}>
                <summary>
                  <img src={v.id.startsWith('thought:') ? thoughtPicture(v.id.slice(8)) : portrait(v.id)} alt='' />
                  <b className={v.cls}>{v.name}</b>
                  <span className='state'>{on ? 'is on it' : `did ${plural(doneIn(calls), 'thing')}`}</span>
                  {on && calls[0]?.at ? <Since from={calls[0].at} /> : spent >= 1000 && <span className='took'>{time(spent)}</span>}
                </summary>
                <Steps calls={calls} live={on} now='Going over what it found…' />
              </details>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

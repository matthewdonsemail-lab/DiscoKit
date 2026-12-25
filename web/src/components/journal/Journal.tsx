'use client';

// The journal, over the game, laid out from footage of it: the index on the left, by day,
// ACTIVE or DONE; the entry on the right on the FELD device's screen, the painting showing
// through its glass, with the profile frame beside it. The white brush stroke marks what's
// picked. People and links read as they do in the dialogue (RichText).
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { game } from '~/store/gameSlice';
import { play } from '~/lib/audio';
import { ATTR_COLOR } from '~/lib/rules';
import RichText from '~/components/game/RichText';
import { Bone, Bones } from '~/components/game/Bone';
import { skillImages } from '@/utils/skillImages';
import brush from '../../../../skill-editor/src/content/images/ui/paint-white.png';
import type { Journal as View, JournalCheck } from '../../../../engine/game/journal';
import './journal.css';

type Tab = 'tasks' | 'checks' | 'notes';
const TABS: [Tab, string][] = [['tasks', 'Tasks'], ['checks', 'Checks'], ['notes', 'Notes']];
const EMPTY: Record<Tab, string> = {
  tasks: 'No tasks yet. Talk to your skills: when there is something worth doing, it goes in here.',
  checks: 'No checks yet. They show up here as they come up, and stay until you pass them.',
  notes: 'Nothing established yet. Facts and decisions you settle with your skills are kept here.',
};
const PORTRAIT = Object.fromEntries(Object.entries(skillImages).map(([k, v]) => [k.toLowerCase(), v]));
const color = (cls?: string) => ({ '--c': ATTR_COLOR[cls ?? ''] ?? '#d8431c' }) as React.CSSProperties;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'long', hour: '2-digit', minute: '2-digit' }) : '');
// The day a row goes under: the weekday, with its date once it's over a week old.
const dayOf = (iso?: string) => {
  if (!iso) return 'Earlier';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, Date.now() - +d < 6 * 864e5 ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'short' });
};

export default function Journal({ onClose, leaving = false }: { onClose: () => void; leaving?: boolean }) {
  const dispatch = useAppDispatch();
  const stats = useAppSelector((s) => s.character.stats);
  const levels = stats?.levels;
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('tasks');
  const [done, setDone] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState<number | null>(null); // how far down the index: the bead on its rail
  useEffect(() => {
    dispatch(game.journalSeen());
    fetch('/api/journal').then((r) => (r.ok ? r.json() : Promise.reject(new Error('journal')))).then(setView).catch(() => setFailed(true));
  }, [dispatch]);

  const levelOf = (c: JournalCheck) => levels?.[c.id] ?? 0;
  const again = (c: JournalCheck) => c.state === 'locked' && levelOf(c) > (c.beat ?? 99);
  const status = (c: JournalCheck) => (again(c) ? 'Open again' : { open: 'Open now', locked: 'Locked', passed: 'Passed', lost: 'Failed for good' }[c.state]);

  // Every entry has a state: open or started is still in play; done, failed, expired and
  // dropped are closed but kept. The tab is the same split it always was, only closed is wider.
  const STATE: Record<string, string> = { open: 'Open', claimed: 'Started', done: 'Done', failed: "Didn't work out", expired: 'Expired', dropped: 'Dropped' };
  const stateName = (t: { status?: string; doneAt?: string | null }) => t.status ?? (t.doneAt ? 'done' : 'open');
  const isClosedNow = (t: { status?: string; doneAt?: string | null }) => ['done', 'failed', 'expired', 'dropped'].includes(stateName(t));

  // The tab's rows, under the day each came: what's still open, or what's behind you.
  type Row = { key: string; label: string; at?: string; tag?: string };
  const rows: Row[] =
    tab === 'tasks' ? (view?.tasks ?? []).filter((t) => isClosedNow(t) === done).map((t) => {
      const st = stateName(t);
      const tag = st !== 'open' ? `${STATE[st] ?? st}${t.doneAt ? ` – ${when(t.doneAt)}` : ''}` : t.dueAt ? `Due ${when(t.dueAt)}${t.voice ? ` – ${t.voice}` : ''}` : t.voice ?? undefined;
      return { key: t.key, label: t.title, at: t.at, tag };
    })
    : tab === 'checks' ? (view?.checks ?? []).filter((c) => (c.state === 'passed' || c.state === 'lost') === done).map((c) => ({ key: c.key, label: c.text, at: c.at, tag: `${c.skill} – ${status(c)}` }))
    : (view?.notes ?? []).map((n) => ({ key: n.key, label: n.text, at: n.at }));
  const days: [string, Row[]][] = [];
  for (const r of rows) {
    const day = dayOf(r.at);
    if (days.at(-1)?.[0] === day) days.at(-1)![1].push(r);
    else days.push([day, [r]]);
  }
  const at = rows.find((r) => r.key === picked)?.key ?? rows[0]?.key;
  const task = tab === 'tasks' ? view?.tasks.find((t) => t.key === at) : undefined;
  const check = tab === 'checks' ? view?.checks.find((c) => c.key === at) : undefined;
  const note = tab === 'notes' ? view?.notes.find((n) => n.key === at) : undefined;

  const about = (c: JournalCheck) =>
    c.state === 'passed' ? 'You passed it.'
    : c.state === 'lost' ? 'You failed it. It was a red check, so there is no second try.'
    : c.state === 'open' ? 'It is one of your options now.'
    : again(c) ? 'You have raised it since you failed. If the option is still offered, you can try again.'
    : `You failed it at ${c.beat}. Raise ${c.skill} above that to try again.`;

  const turn = (to: boolean) => {
    if (to === done) return;
    play('page');
    setDone(to);
    setScrolled(null);
    setPicked(null);
  };
  const turnTo = (t: Tab) => {
    if (t === tab) return;
    play('page');
    setTab(t);
    setDone(false);
    setScrolled(null);
    setPicked(null);
  };
  const mark = async (key: string, state: string) => {
    const r = await fetch('/api/journal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, state }) }).catch(() => null);
    if (!r?.ok) return void play('passiveFail');
    play(state === 'done' ? 'taskDone' : 'pointDown');
    setView(await r.json());
  };
  const p = stats?.progress;
  const title = task?.title ?? check?.text ?? (note && 'Case note');
  const stamp = task ? (task.doneAt ? `${STATE[stateName(task)] ?? 'Done'} – ${when(task.doneAt)}` : task.dueAt ? `Due – ${when(task.dueAt)}` : `Filled – ${when(task.at)}`) : check ? `${check.red ? 'Red' : 'White'} check – ${check.difficulty} ${check.target}` : note?.at ? `Settled – ${when(note.at)}` : '';

  return (
    <div className={`panel-screen journal${leaving ? ' leaving' : ''}`} style={{ '--brush': `url(${brush.src})` } as React.CSSProperties}>
      <div className='index'>
        <h1>Journal</h1>
        <nav className='tabs'>
          {TABS.map(([t, label]) => <button key={t} className={t === tab ? 'on' : ''} aria-pressed={t === tab} onClick={() => turnTo(t)}>{label}</button>)}
        </nav>
        <div className='list'>
        <i className='rail' aria-hidden style={{ '--at': scrolled ?? 1 } as React.CSSProperties} />
        <div
          className='rows'
          key={`${tab}${done}`}
          ref={(el) => { if (el && el.scrollHeight > el.clientHeight + 1 && scrolled == null) setScrolled(0); }}
          onScroll={(e) => { const el = e.currentTarget; setScrolled(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)); }}
        >
          {failed ? <p className='empty'>The journal could not be read. Close it and open it again.</p> : view && !rows.length && <p className='empty'>{done && tab !== 'notes' ? 'Nothing here yet.' : EMPTY[tab]}</p>}
          {!view && !failed && [[70, 92, 54], [81, 63]].map((day, i) => (
            <section key={i} className='waiting' role='status' aria-label='Loading'>
              <h2><Bone w={36} /></h2>
              {day.map((w) => <Bone key={w} w={w} className='row-bone' />)}
            </section>
          ))}
          {days.map(([day, list]) => (
            <section key={day}>
              <h2>{day}</h2>
              <ul>
                {list.map((r) => (
                  <li key={r.key}>
                    <button className={r.key === at ? 'on' : ''} aria-pressed={r.key === at} onClick={() => { play('pick'); setPicked(r.key); }}>
                      <RichText text={r.label} />
                      {r.tag && <small>{r.tag}</small>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        </div>
        {tab !== 'notes' && (
          <nav className='which'>
            <button className={done ? '' : 'on'} aria-pressed={!done} onClick={() => turn(false)}>Active</button>
            <i>/</i>
            <button className={done ? 'on' : ''} aria-pressed={done} onClick={() => turn(true)}>Done</button>
          </nav>
        )}
      </div>
      <div className='device'>
        <p className='spool' aria-hidden><span>ARCHIVAL • SPOOL</span><span>400+</span></p>
        <div className='screen'>
          <i className='cross tl' /><i className='cross tm' /><i className='cross tr' /><i className='cross bm' /><i className='cross br' />
          {!view && !failed && (
            <article aria-hidden>
              <h2><Bone w={58} /></h2>
              <p className='stamp'><Bone w={30} /></p>
              <div className='text'><Bones widths={[96, 100, 91, 97, 44]} /></div>
            </article>
          )}
          {title && (
            <article key={`${tab}${at}`}>
              <h2><RichText text={title} /></h2>
              {stamp && <p className='stamp'>{stamp}</p>}
              <div className='text'>
                <p><RichText text={task?.text ?? note?.text ?? (check ? about(check) : '')} /></p>
                {task?.said && <p className='said'>You had said: <RichText text={task.said} /></p>}
                {task?.voice && <p className='said'>For: <RichText text={task.voice} /></p>}
                {task?.status && task.status !== 'open' && <p className='said'>On the list: <RichText text={STATE[task.status] ?? task.status} /></p>}
                {task?.result && <p className='said'>What came of it: <RichText text={task.result} /></p>}
              </div>
              {task && (isClosedNow(task)
                ? <button className='act' onClick={() => mark(task.key, 'open')}>Put it back</button>
                : <>
                    <button className='act' onClick={() => mark(task.key, 'done')}>Mark as done</button>
                    <button className='act' onClick={() => mark(task.key, 'failed')}>Didn&apos;t work out</button>
                    <button className='act' onClick={() => mark(task.key, 'dropped')}>Drop it</button>
                  </>)}
              {check?.state === 'locked' && <button className='act' onClick={() => { dispatch(game.focusSkill(check.id)); dispatch(game.openPanel('character')); }}>Open {check.skill}</button>}
            </article>
          )}
          <aside style={color(check?.cls)}>
            {check && PORTRAIT[check.id] ? (
              <>
                <Image src={PORTRAIT[check.id]} width={368} height={512} alt='' />
                <b>{check.skill}</b>
                <span>Yours: {levelOf(check)}</span>
              </>
            ) : (
              <>
                <b>Officer profile{stats?.sheet && !stats.sheet.begun ? ' incomplete' : ''}</b>
                {p && <span>Experience {p.into}/{p.next}<br />Skill points {p.available}</span>}
                {stats?.sheet && <span>Signature skill<br />{stats.skills[stats.sheet.signature]?.name}</span>}
              </>
            )}
          </aside>
        </div>
        <p className='feld' aria-hidden><i /> FELD • DEVICE <span>WAVE 300 ~ 2100 L</span><i /></p>
      </div>
    </div>
  );
}

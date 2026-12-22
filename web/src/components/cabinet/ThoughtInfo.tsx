'use client';

// Right: the thought you're looking at. Its picture and name, what it does, its problem, and
// what you can do with it: internalize it into a free slot, or forget it. What it turns out
// to be, its solution and its bonus, comes only once it's internalized.
import { useState } from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import ThoughtWeight from './ThoughtWeight';
import { useCabinet } from './useCabinet';
import { cabinet } from '~/store/cabinetSlice';
import { thoughtPicture, thoughtType, ATTR_NAME } from '~/lib/thoughts';
import { ATTR_COLOR } from '~/lib/rules';

export default function ThoughtInfo() {
  const { view, selected, tab } = useAppSelector((s) => s.cabinet);
  const dispatch = useAppDispatch();
  const { internalize, forget } = useCabinet();
  const [error, setError] = useState<{ id: string; why: string } | null>(null);
  if (!view) return <aside className='info' />;
  const t = view.thoughts.find((x) => x.id === selected && x.state);
  const words = t ? t.name.toUpperCase().split(' ') : [];
  const half = Math.ceil(words.length / 2);
  if (!t)
    return (
      <aside className='info nothing'>
        <h2 className='tname'><span>NOTHING ON</span><span className='band'>YOUR MIND YET</span></h2>
        <p className='text'>Thoughts come to you as you talk, when something you say brings one on. Then you decide which to take up: each one needs a slot, and four turns to internalize.</p>
      </aside>
    );
  const done = t.state === 'internalized';
  const free = !view.slots || view.slots.used < view.slots.open;
  const does = t.effects.filter((e) => e.when === (done ? 'completion' : 'research'));
  const run = async (what: Promise<string | null>) => {
    const why = await what;
    setError(why ? { id: t.id, why } : null);
  };
  return (
    <aside className='info'>
      <div className='info-body' key={t?.id}>
      {t && (
        <>
          {/* The painting fills the panel and bleeds out at rough edges, as in the game. */}
          <div className='art'>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thoughtPicture(t.id)} alt='' />
          </div>
          <h2 className='tname'>
            <span>{words.slice(0, half).join(' ')}</span>
            {words.length > 1 && <span className='band'>{words.slice(half).join(' ')}</span>}
          </h2>
          <div className='effects'>
            {(() => {
              const type = done ? thoughtType(t.effects) : null;
              return <p className='type' style={type ? { color: ATTR_COLOR[type] } : undefined}>{done ? `${type ? ATTR_NAME[type] : 'Unique'} thought` : t.state === 'gained' ? 'Waiting for a slot' : `Internalizing: ${t.turnsLeft} ${t.turnsLeft === 1 ? 'turn' : 'turns'} left`}</p>;
            })()}
            <ThoughtWeight id={t.id} />
            {does.map((e, i) => (
              <p key={i}>
                {!done && 'While you work on it: '}<span className={e.bonus.startsWith('-') ? 'minus' : 'plus'}>{e.bonus}</span> {e.label && <span className='label'>— {e.label}</span>}
              </p>
            ))}
          </div>
          <div className='tabs'>
            <button className={tab === 'problem' || !done ? 'on' : ''} onClick={() => dispatch(cabinet.tab('problem'))}>Problem</button>/
            <button className={tab === 'solution' && done ? 'on' : ''} disabled={!done} title={done ? undefined : 'Internalize it to find out'} onClick={() => dispatch(cabinet.tab('solution'))}>
              Solution
            </button>
          </div>
          <p className='text'>{tab === 'solution' && done ? t.solution : t.problem}</p>
          {t.state === 'gained' ? (
            <button className='forget research' disabled={!free} title={free ? 'Into a free slot, for four turns' : 'No free slot: open one, or forget a thought'} onClick={() => run(internalize(t.id))}>{free ? 'Internalize' : 'No free slot'}</button>
          ) : (
            <button className='forget' disabled={view.progress.available < 1} title='Frees its slot, for a skill point' onClick={() => run(forget(t.id))}>Forget<span>◆</span></button>
          )}
          {error?.id === t.id && <p className='why'>{error.why}</p>}
          {(t.evidence ?? []).length > 0 && (
            <div className='found'>
              <h4>In your messages{t.situations?.length ? `: ${t.situations.join(', ')}` : ''}</h4>
              {t.evidence.map((e, i) => (
                <p key={i}>
                  “{e.text}” <span>{e.at} · {e.platform}{e.with?.length ? ` · ${e.with.join(', ')}` : ''}{e.situation ? ` · ${e.situation}` : ''}</span>
                </p>
              ))}
            </div>
          )}
        </>
      )}
      </div>
    </aside>
  );
}

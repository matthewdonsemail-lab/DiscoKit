'use client';

// Right: the thought you're looking at, mapped from your messages. Its picture and name,
// its type and what it does, its problem and solution, and the messages it came from.
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import ThoughtWeight from './ThoughtWeight';
import { cabinet } from '~/store/cabinetSlice';
import { thoughtPicture, thoughtType, ATTR_NAME } from '~/lib/thoughts';
import { ATTR_COLOR } from '~/lib/rules';

export default function ThoughtInfo() {
  const { view, selected, tab } = useAppSelector((s) => s.cabinet);
  const dispatch = useAppDispatch();
  if (!view) return <aside className='info' />;
  const t = view.thoughts.find((x) => x.id === selected);
  const words = t ? t.name.toUpperCase().split(' ') : [];
  const half = Math.ceil(words.length / 2);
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
              const type = thoughtType(t.effects);
              return <p className='type' style={type ? { color: ATTR_COLOR[type] } : undefined}>{type ? ATTR_NAME[type] : 'Unique'} thought{t.discovered ? '' : ', not in your messages yet'}</p>;
            })()}
            <ThoughtWeight id={t.id} />
            {t.effects.filter((e) => e.when === 'completion').map((e, i) => (
              <p key={i}>
                <span className={e.bonus.startsWith('-') ? 'minus' : 'plus'}>{e.bonus}</span> {e.label && <span className='label'>— {e.label}</span>}
              </p>
            ))}
          </div>
          <div className='tabs'>
            <button className={tab === 'problem' ? 'on' : ''} onClick={() => dispatch(cabinet.tab('problem'))}>Problem</button>/
            <button className={tab === 'solution' ? 'on' : ''} onClick={() => dispatch(cabinet.tab('solution'))}>
              Solution
            </button>
          </div>
          <p className='text'>{tab === 'solution' ? t.solution : t.problem}</p>
          {(t.evidence ?? []).length > 0 && (
            <div className='found'>
              <h4>Where it came from{t.situations?.length ? `: ${t.situations.join(', ')}` : ''}</h4>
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

'use client';

// Your character sheet, over the game, laid out and working as the game's does (measured from
// footage of it): four attributes with their six skills, and the one you've picked beside
// them. A skill's diamonds are the points it can learn; it has its colour once it has one.
// LEVEL UP puts a point in, REVERT takes back what you haven't accepted, ACCEPT keeps it.
// Before you start, the attributes and the signature skill are yours to set, once.
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { character, type Stats } from '~/store/characterSlice';
import { game } from '~/store/gameSlice';
import { skillImages } from '@/utils/skillImages';
import iconSignature from '../../../../skill-editor/src/content/icons/signature.png';
import '../../../../skill-editor/src/styles/globals.css';
import { ATTRIBUTES, ATTRIBUTE_MAX, ATTRIBUTE_POINTS, capOf, filledOf, levelOn, type Sheet } from '../../../../engine/game/sheet';
import { ATTR_COLOR } from '~/lib/rules';
import { play } from '~/lib/audio';
import { Bone, Bones } from '~/components/game/Bone';
import SkillPanel from './SkillPanel';
import Diamonds from './Diamonds';

const CLS: Record<string, string> = { Intellect: 'int', Psyche: 'psy', Physique: 'fys', Motorics: 'mot' };
// The skill editor's names for the skills ('inlandEmpire'), by the game's ('inlandempire').
const KEYS = Object.fromEntries(Object.keys(skillImages).map((k) => [k.toLowerCase(), k]));
const save = (body: unknown) => fetch('/api/character', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()) as Promise<{ ok: boolean; error?: string }>;

export default function CharacterPanel({ onClose, leaving = false }: { onClose: () => void; leaving?: boolean }) {
  const dispatch = useAppDispatch();
  const stats = useAppSelector((s) => s.character.stats);
  // What it was opened for: a locked check sends you to its skill.
  const focus = useAppSelector((s) => s.game.focusSkill);
  const [picked, setPicked] = useState<string | null>(focus);
  const [more, setMore] = useState<Record<string, number>>({}); // points put in, not accepted yet
  const [start, setStart] = useState<Pick<Sheet, 'attributes' | 'signature'> | null>(null); // who you start as, being set
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    dispatch(game.focusSkill(null));
    fetch('/api/stats').then((r) => r.json()).then((s: Stats | null) => { if (s) dispatch(character.setStats(s)); else setFailed(true); }).catch(() => setFailed(true));
  }, [dispatch]);

  const saved = stats?.sheet;
  const skills = useMemo(() => Object.entries(stats?.skills ?? {}).map(([id, s]) => ({ id, name: s.name, attribute: s.attribute })), [stats]);
  // The sheet as it would be with what you've changed.
  const sheet = useMemo((): Sheet | null => {
    if (!saved) return null;
    const learned = { ...saved.learned };
    for (const [id, n] of Object.entries(more)) learned[id] = (learned[id] ?? 0) + n;
    return { ...saved, ...(saved.begun ? {} : start), learned };
  }, [saved, start, more]);
  if (!stats || !saved || !sheet)
    return (
      <div className={`panel-screen editor sheet${leaving ? ' leaving' : ''}`} aria-busy={!failed}>
        <button className='panel-x' onClick={onClose} title='Close (Esc)' aria-label='Close'>✕</button>
        <div className='grid'>
          {!failed && ATTRIBUTES.map((a) => (
            <section key={a} style={{ '--c': ATTR_COLOR[CLS[a]] } as React.CSSProperties}>
              <header>
                <b><Bone w='.62em' h='.72em' /></b>
                <span className='attr'>{a}</span>
              </header>
              {Array.from({ length: 6 }, (_, i) => <span key={i} className='card bone' />)}
            </section>
          ))}
        </div>
        <div className='side'>
          <h2>Character sheet</h2>
          <div className='skill-panel'>
            {failed ? <p className='sp-line'>Your character could not be read. Close this and open it again.</p> : (
              <>
                <div className='sp-picture'><Bone h={100} /></div>
                <Bone w={70} h='26px' className='sp-title-bone' />
                <Bones widths={[96, 100, 61]} />
              </>
            )}
          </div>
        </div>
      </div>
    );

  const begun = saved.begun;
  const id = picked && stats.skills[picked] ? picked : sheet.signature;
  const placed = Object.values(more).reduce((a, b) => a + b, 0);
  const left = (stats.progress?.available ?? 0) - placed;
  const free = ATTRIBUTE_POINTS - ATTRIBUTES.reduce((n, a) => n + sheet.attributes[a], 0);
  const skill = skills.find((s) => s.id === id)!;
  const full = filledOf(sheet, id) >= capOf(sheet, skill, skills);
  const bonus = (s: string) => saved.bonus[s] ?? 0;
  const total = (s: (typeof skills)[number]) => Math.max(1, levelOn(sheet, s) + bonus(s.id));

  const attribute = (a: (typeof ATTRIBUTES)[number], by: number) => {
    play(by > 0 ? 'pointUp' : 'pointDown');
    setStart({ signature: sheet.signature, attributes: { ...sheet.attributes, [a]: sheet.attributes[a] + by } });
  };
  const levelUp = () => {
    if (full || left < 1 || !begun) return;
    play('pointUp');
    setError('');
    setMore({ ...more, [id]: (more[id] ?? 0) + 1 });
  };
  const revert = () => {
    play('pointDown');
    setError('');
    setMore({});
    setStart(null);
  };
  const accept = async () => {
    if (busy) return;
    setBusy(true);
    const r = await save(begun ? { learn: more } : { begin: { attributes: sheet.attributes, signature: sheet.signature } }).catch(() => ({ ok: false, error: 'Could not save' }));
    if (!r.ok) {
      play('passiveFail');
      setError(r.error ?? 'Could not save');
      return setBusy(false);
    }
    const s = (await fetch('/api/stats').then((x) => x.json()).catch(() => null)) as Stats | null;
    if (s) dispatch(character.setStats(s)); // the odds and any locked check follow
    play('accept');
    setBusy(false);
    setMore({});
    setStart(null);
    if (begun) onClose();
  };

  return (
    <div className={`panel-screen editor sheet${leaving ? ' leaving' : ''}`}>
      <button className='panel-x' onClick={onClose} title='Close (Esc)' aria-label='Close'>✕</button>
      <div className='grid'>
        {ATTRIBUTES.map((a) => (
          <section key={a} style={{ '--c': ATTR_COLOR[CLS[a]] } as React.CSSProperties}>
            <header>
              <b>{sheet.attributes[a]}</b>
              <Diamonds filled={sheet.attributes[a]} of={sheet.attributes[a]} />
              <span className='attr'>{a}</span>
              {begun ? <i className='tag' /> : (
                <span className='set'>
                  <button onClick={() => attribute(a, -1)} disabled={sheet.attributes[a] <= 1} aria-label={`${a} down`}>−</button>
                  <button onClick={() => attribute(a, 1)} disabled={sheet.attributes[a] >= ATTRIBUTE_MAX || free < 1} aria-label={`${a} up`}>+</button>
                </span>
              )}
            </header>
            {skills.filter((s) => s.attribute === a).map((s) => {
              const cap = capOf(sheet, s, skills);
              const filled = filledOf(sheet, s.id);
              return (
                <button key={s.id} className={`card${s.id === id ? ' on' : ''}${filled ? '' : ' grey'}${begun && left > 0 && filled < cap ? ' open' : ''}`} aria-pressed={s.id === id} aria-label={`${s.name}, ${total(s)}`} onClick={() => { play('pick'); setPicked(s.id); }}>
                  <Image src={skillImages[KEYS[s.id]]} width={368} height={512} alt='' />
                  {sheet.signature === s.id && <Image className='crown' src={iconSignature} width={184} height={184} alt='Signature skill' />}
                  <span className='foot'>
                    <Diamonds filled={filled} of={cap} />
                    <span className='line'><span className='name'>{s.name}</span><b>{total(s)}</b></span>
                  </span>
                </button>
              );
            })}
          </section>
        ))}
      </div>
      <div className='side'>
        <h2>Character sheet</h2>
        <SkillPanel
          id={id} name={KEYS[id]} cls={CLS[skill.attribute]} attribute={skill.attribute} base={sheet.attributes[skill.attribute]}
          learned={sheet.learned[id] ?? 0} signature={sheet.signature === id} filled={filledOf(sheet, id)} cap={capOf(sheet, skill, skills)} total={total(skill)}
        >
          {begun ? (
            <div className='spend'>
              <p>Experience: {stats.progress?.into ?? 0}/{stats.progress?.next ?? 100}</p>
              <p className='points'>Skill points: {left > 9 ? <>{left} <Diamonds filled={1} of={1} /></> : <Diamonds filled={left} of={left} />}</p>
              <button className='levelup' onClick={levelUp} disabled={full || left < 1} title={full ? `As far as it goes: ${skill.attribute} sets the limit` : left < 1 ? 'No skill points: every 100 experience is one' : 'Put a skill point in'}><span>Level up</span><i>◇</i></button>
            </div>
          ) : (
            <div className='spend'>
              <p>Pick one signature skill: it gets +1, and every {skill.attribute} skill can go one further.</p>
              <button className='levelup' onClick={() => { play('remember'); setStart({ attributes: sheet.attributes, signature: id }); }} disabled={sheet.signature === id}><span>{sheet.signature === id ? 'Your signature skill' : 'Make it your signature'}</span></button>
            </div>
          )}
        </SkillPanel>
        {(!begun || placed > 0 || error) && (
          <footer>
            <p className={error ? 'bad' : ''}>
              {error || (begun ? `${placed} ${placed === 1 ? 'point' : 'points'} placed, not kept until you accept` : free ? `${free} attribute ${free === 1 ? 'point' : 'points'} left to place` : 'Who you start as, suggested by your own messages. You set this once.')}
            </p>
            <div>
              <button className='revert' onClick={revert} disabled={busy || (!placed && !start)}>Revert</button>
              <button className='accept' onClick={accept} disabled={busy || (begun ? !placed : free !== 0)}>{begun ? 'Accept changes & close' : 'Accept'}</button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}

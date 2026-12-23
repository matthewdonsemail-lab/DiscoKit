'use client';

// The right-hand side of the character sheet: the skill you've picked. Its picture, points and
// what its level is made of as the game shows them, then (children) spending a point, then
// what's worth knowing about it in your game, folded. INFO turns to what your messages say
// around its subject, with the game's own words on it over the picture.
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useAppSelector } from '~/store/hooks';
import { skillDescriptions } from '@/utils/skillDescriptions';
import { skillImages } from '@/utils/skillImages';
import iconSignature from '../../../../skill-editor/src/content/icons/signature.png';
import { ATTR_COLOR } from '~/lib/rules';
import { useWeights } from '~/components/weights/useWeights';
import { play, playSkill } from '~/lib/audio';
import { Bone } from '~/components/game/Bone';
import SkillAround from './SkillAround';
import Diamonds from './Diamonds';

type Info = {
  id: string; ability: string; triggers: string[]; flaw: string;
  level: { level: number; thoughts: { name: string; bonus: number }[] };
  evidence: { text: string; at: string; platform: string }[];
  record: { lines: number; passed: number; failed: number; rolled: { text: string; success: boolean; difficulty: string; target: number }[]; said: { text: string; at: string | null }[] };
};

const POINTS = 6; // two is as it comes, none is muted (weights 0 to 3, half a step a point)
const WORDS = ['Muted', 'Rarely', 'As it comes', 'A bit more', 'Often', 'Very often', 'All the time'];

const titled = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').toUpperCase().replace('HAND EYE', 'HAND / EYE');
const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

type Props = {
  id: string; name: string; cls: string; attribute: string; base: number;
  learned: number; signature: boolean; filled: number; cap: number; total: number;
  children: React.ReactNode;
};

// name: the skill editor's name for it, which its pictures and descriptions go by.
export default function SkillPanel({ id, name: key, cls, attribute, base, learned, signature, filled, cap, total, children }: Props) {
  const stats = useAppSelector((s) => s.character.stats);
  const { data, set, reset, randomize } = useWeights();
  const [guide, setGuide] = useState(false); // INFO
  const [open, setOpen] = useState<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [asked, setAsked] = useState(''); // the skill it last heard back about, found or not

  // Again whenever your saved levels change: where the level comes from changes with them.
  useEffect(() => {
    let gone = false;
    fetch(`/api/skill?id=${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((i: Info | null) => { if (!gone) setInfo(i); })
      .catch(() => {})
      .finally(() => { if (!gone) setAsked(id); });
    return () => { gone = true; };
  }, [id, stats]);
  const now = info?.id === id ? info : null;

  const row = data?.skills.find((r) => r.id === id);
  const thoughts = now?.level.thoughts ?? [];
  const turn = (on: boolean) => {
    play('fold');
    setGuide(on);
  };

  // The skill you pick answers with its own sound, where the game gave it one.
  const shown = useRef(key);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.scrollTo(0, 0); }, [key, guide]); // each from its top
  useEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    if (row) void playSkill(row.name);
  }, [key, row]);


  const speaks = !row || row.weight === 0 ? 0 : Math.max(1, Math.min(POINTS, Math.round(row.weight * 2)));
  const rec = now?.record;
  const checks = rec ? rec.passed + rec.failed : 0;
  const fold = (name: string, title: string, aside: React.ReactNode, body: React.ReactNode) => (
    <section key={name} className={`sp-fold${open === name ? ' open' : ''}`}>
      <button className='sp-head' aria-expanded={open === name} onClick={() => { play('fold'); setOpen(open === name ? null : name); }}>
        <span className='tw' />
        <span>{title}</span>
        <span className='aside'>{aside}</span>
      </button>
      {open === name && <div className='sp-body'>{body}</div>}
    </section>
  );

  return (
    <aside ref={panel} className='skill-panel' style={{ '--c': ATTR_COLOR[cls] ?? '#e9e7e1' } as React.CSSProperties}>
      <div className='sp-pick'>
        {guide ? <button onClick={() => turn(false)}>Overview</button> : <b>Overview</b>}
        <i>/</i>
        {guide ? <b>Info</b> : <button onClick={() => turn(true)}>Info</button>}
      </div>
      <div className={`sp-picture${guide ? ' dark' : ''}`}>
        <Image className='sp-face' src={skillImages[key]} width={368} height={512} alt='' />
        {signature && !guide && <Image className='crown' src={iconSignature} width={368} height={368} alt='Signature skill' />}
        {!guide && <Diamonds filled={filled} of={cap} />}
        {guide && <div className='guide'>{skillDescriptions[key].slice(1).map((t: string) => <p key={t}>{t}</p>)}</div>}
      </div>
      <h3 id='panel-skill-title'>{titled(key)}</h3>
      <p className='sp-line'>{skillDescriptions[key][0]}</p>
      {guide && <SkillAround id={id} name={row?.name ?? titled(key)} />}
      {!guide && (<>
      <div className='sp-sum'>
        <ul>
          <li>{attribute} base: <b>+{base}</b></li>
          <li>Learned skill: <b>{learned ? `+${learned}` : 0}</b></li>
          {signature && <li>Signature skill: <b>+1</b></li>}
          {thoughts.map((t) => <li key={t.name}>{t.name}: <b>{signed(t.bonus)}</b></li>)}
        </ul>
        <div className='sp-total'><span>Total:</span><b>{total}</b></div>
      </div>
      {children}

      <div className='sp-folds'>
        {!now && asked !== id && [46, 30, 42, 34].map((w) => <section key={w} className='sp-fold'><span className='sp-head-bone'><Bone w={w} /></span></section>)}
        {(now || asked === id) && row && fold('speaks', 'How much it speaks', open === 'speaks' ? WORDS[speaks] : <span className='mini'>{Array.from({ length: POINTS }, (_, i) => <i key={i} className={i < speaks ? 'on' : ''} />)}</span>, (
          <>
            <div className='sp-points'>
              {Array.from({ length: POINTS }, (_, i) => (
                // Clicking the last point it has takes that one away, down to muted.
                <button key={i} className={i < speaks ? 'on' : ''} aria-label={`${i + 1} of ${POINTS}: ${WORDS[i + 1]}`} title={WORDS[i + 1]} onClick={() => { play(i + 1 === speaks ? 'pointDown' : 'pointUp', { volume: 0.6 }); set('skills', row.id, (i + 1 === speaks ? i : i + 1) / 2); }}><i /></button>
              ))}
            </div>
            <p className='all'>All skills: <button onClick={() => { play('roll'); randomize('skills'); }}>Randomize</button> / <button onClick={() => { play('pointDown'); reset('skills'); }}>Reset</button></p>
          </>
        ))}
        {now?.ability && fold('does', 'What it does', null, (
          <>
            <p>{now.ability}</p>
            <h5>Speaks up when</h5>
            <ul>{now.triggers.map((t) => <li key={t}>{t.replace(/^./, (c) => c.toUpperCase())}</li>)}</ul>
            <h5>Its flaw</h5>
            <p>{now.flaw}</p>
          </>
        ))}
        {now && now.evidence.length > 0 && fold('why', 'From your messages', null, (
          <>{now.evidence.map((e) => <blockquote key={e.text}>{clip(e.text, 170)}<cite>{e.platform} · {e.at}</cite></blockquote>)}</>
        ))}
        {rec && fold('record', 'In your game', rec.lines ? `${rec.lines} ${rec.lines === 1 ? 'line' : 'lines'}` : 'Silent so far', rec.lines || rec.rolled.length ? (
          <>
            {checks > 0 && <p>It passed <b>{rec.passed}</b> of its {checks} passive checks.</p>}
            {rec.rolled.length > 0 && <h5>Checks you rolled with it</h5>}
            {rec.rolled.map((r, i) => <p key={i} className={`rolled ${r.success ? 'win' : 'lose'}`}><b>{r.success ? 'Success' : 'Failure'}</b> {r.difficulty} {r.target}: {clip(r.text, 110)}</p>)}
            {rec.said.length > 0 && <h5>What it said last</h5>}
            {rec.said.slice(0, 2).map((l, i) => <blockquote key={i}>{clip(l.text, 200)}</blockquote>)}
          </>
        ) : <p>It hasn&apos;t spoken yet. Give it more points above to hear from it.</p>)}
      </div>
      </>)}
    </aside>
  );
}

'use client';

// Middle: the cabinet as the game shows it. The painting as a thermogram (listeningkit-templates'
// thermograph_orange LUT) and the diamond lattice of its twelve slots: empty until you put a
// thought in one, and shut until you open it. Beside it, the thoughts that have come to you.
import type React from 'react';
import { useState } from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { cabinet, type CabinetView, type Sort, type CabinetThought } from '~/store/cabinetSlice';
import { play } from '~/lib/audio';
import { thoughtPicture, thoughtType, ATTR_NAME, type Attr } from '~/lib/thoughts';
import { ATTR_COLOR } from '~/lib/rules';
import { Bone } from '~/components/game/Bone';
import { useCabinet } from './useCabinet';

// Columns' centres and their stagger, in percent of the lattice's width (the game's layout).
const COL_X = [17, 50, 83];
const COL_OFF = [0.8, 0, 0.45];
const STEP = 31; // row to row
// A thread from one name banner to the next, as the game draws them: out of the side of one
// banner, a soft S-curve with a slight hand-drawn wobble, into the side of the other.
const BANNER_Y = 6.8; // banner centre below the slot centre, in lattice units
const BANNER_HALF = 12.2; // half a banner's width
function thread(x1: number, y1: number, x2: number, y2: number, seed: number) {
  const dir = x2 > x1 ? 1 : -1;
  const ax = x1 + dir * BANNER_HALF, ay = y1 + BANNER_Y, bx = x2 - dir * BANNER_HALF, by = y2 + BANNER_Y;
  const reach = Math.abs(bx - ax) * 0.38 + 2;
  const c1 = [ax + dir * reach, ay], c2 = [bx - dir * reach, by];
  const len = Math.hypot(bx - ax, by - ay);
  const pts: string[] = [];
  for (let k = 0; k <= 28; k++) {
    const t = k / 28, u = 1 - t;
    const x = u * u * u * ax + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * bx;
    const y = u * u * u * ay + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * by;
    // A little wobble, fading at both ends so it leaves and meets the banners cleanly.
    const w = Math.sin(t * Math.PI) * Math.sin(t * len * 0.45 + seed) * 0.8;
    pts.push(`${(x).toFixed(2)},${(y + w).toFixed(2)}`);
  }
  return pts.join(' ');
}

const SORTS: [Sort, string][] = [['status', 'Status'], ['date', 'Date'], ['az', 'A-Z']];

function sorted(list: CabinetThought[], sort: Sort) {
  const rank = (t: CabinetThought) => (t.state === 'gained' ? 0 : t.state === 'internalizing' ? 1 : 2);
  return [...list].sort((a, b) =>
    sort === 'az' ? a.name.localeCompare(b.name)
    : sort === 'date' ? b.gainedAt.localeCompare(a.gainedAt)
    : rank(a) - rank(b) || b.gainedAt.localeCompare(a.gainedAt),
  );
}

// The cabinet's slots: three to begin with, each one more for a skill point.
function Slots({ view }: { view: CabinetView }) {
  const { openSlot } = useCabinet();
  const [error, setError] = useState('');
  if (!view.slots) return null;
  const { used, open, all } = view.slots;
  const points = view.progress.available;
  const buy = async () => setError((await openSlot()) ?? '');
  return (
    <p className='slots'>
      Slots: {used} of {open} used
      {open < all && <button onClick={buy} disabled={points < 1} title={points < 1 ? 'No skill points: every 100 experience is one' : 'Open another slot'}>Open one for ◆</button>}
      {error && <em>{error}</em>}
    </p>
  );
}

// Where a slot sits in the lattice, in its units.
const place = (i: number) => ({ x: COL_X[i % 3], y: 14 + (Math.floor(i / 3) + COL_OFF[i % 3]) * STEP });

// The cabinet while your thoughts are on their way: its twelve diamonds and its list.
function Waiting() {
  const slots = Array.from({ length: 12 }, (_, i) => place(i));
  const height = Math.max(...slots.map((p) => p.y)) + 16;
  return (
    <section className='tree' role='status' aria-label='Loading'>
      <i className='cross a' aria-hidden />
      <i className='cross b' aria-hidden />
      <div className='lattice-scroll'>
        <div className='lattice' style={{ aspectRatio: `100 / ${height}` }}>
          {slots.map(({ x, y }, i) => (
            <span key={i} className='slot' style={{ left: `${x}%`, top: `${(y / height) * 100}%` }}><span className='diamond bone' /></span>
          ))}
        </div>
      </div>
      <div className='list'>
        <p className='slots'><Bone w={55} /></p>
        <ul>{[72, 58, 84, 66, 49, 77].map((w) => <li key={w}><Bone w={w} /></li>)}</ul>
      </div>
    </section>
  );
}

export default function ThoughtTree({ failed }: { failed: boolean }) {
  const { view, selected, sort } = useAppSelector((s) => s.cabinet);
  const dispatch = useAppDispatch();
  const { internalize } = useCabinet();
  if (!view) return failed ? <section className='tree' /> : <Waiting />;
  // Three staggered columns of diamonds, filled row by row with the thoughts in a slot, in the
  // order they came; then the empty slots, then the ones still shut.
  const all = view.slots?.all ?? 12, open = view.slots?.open ?? 3;
  // Only what's come to you: a page left open from before can still hold ones that haven't.
  const mine = view.thoughts.filter((t) => t.state && t.gainedAt);
  const held = mine.filter((t) => t.state !== 'gained').sort((a, b) => a.gainedAt.localeCompare(b.gainedAt));
  const slots = Array.from({ length: all }, (_, i) => {
    return { t: held[i] as CabinetThought | undefined, ...place(i) };
  });
  // The thought you're looking at, if it's waiting: an empty slot takes it.
  const waiting = mine.find((t) => t.id === selected && t.state === 'gained');
  const height = Math.max(...slots.map((p) => p.y)) + 16;
  // White crackle between neighbours that came from the same situation in your messages.
  const links: [number, number][] = [];
  slots.forEach((p, i) =>
    slots.forEach((q, j) => {
      if (j <= i || !p.t || !q.t || p.x === q.x || Math.abs(p.x - q.x) > 40 || Math.abs(p.y - q.y) > STEP * 0.9) return;
      if (p.t.situations?.some((x) => q.t!.situations?.includes(x))) links.push([i, j]);
    }),
  );
  const pick = (id: string) => {
    play('hover');
    dispatch(cabinet.select(id));
  };
  return (
    <section className='tree'>
      <i className='cross a' aria-hidden />
      <i className='cross b' aria-hidden />
      <div className='lattice-scroll'>
      <div className='lattice' style={{ aspectRatio: `100 / ${height}` }}>
        <svg className='links' viewBox={`0 0 100 ${height}`} preserveAspectRatio='none' aria-hidden>
          {links.map(([i, j], k) => (
            <polyline key={k} points={thread(slots[i].x, slots[i].y, slots[j].x, slots[j].y, i * 7 + j)} />
          ))}
        </svg>
        {slots.map(({ t, x, y }, i) => {
          const type = t ? thoughtType(t.effects) : null;
          return (
            <button
              key={i}
              className={`slot${t ? ' full' : i >= open ? ' shut' : waiting ? ' ready' : ''}${t?.state === 'internalizing' ? ' working' : ''}${t && t.id === selected ? ' on' : ''}`}
              onClick={() => (t ? pick(t.id) : waiting && void internalize(waiting.id))}
              disabled={!t && (i >= open || !waiting)}
              title={t ? `${t.name}${type ? ` (${ATTR_NAME[type as Attr]})` : ''}` : i >= open ? 'Shut: opening one costs a skill point' : waiting ? `Internalize ${waiting.name} here` : 'An empty slot'}
              style={{ left: `${x}%`, top: `${(y / height) * 100}%`, '--c': type ? ATTR_COLOR[type] : '#e8dcc4' } as React.CSSProperties}
            >
              <span className='diamond'>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {t ? <img src={thoughtPicture(t.id)} alt='' /> : i < open ? <i className='x' /> : null}
              </span>
              {t && <span className='slot-name'>{t.name}{t.state === 'internalizing' && <small>{t.percent}%</small>}</span>}
            </button>
          );
        })}
      </div>
      </div>
      <div className='list'>
        <Slots view={view} />
        <div className='sort'>
          {SORTS.map(([k, label]) => (
            <button key={k} className={sort === k ? 'on' : ''} onClick={() => dispatch(cabinet.sortBy(k))}>
              {label}
            </button>
          ))}
        </div>
        <ul>
          {sorted(mine, sort).map((t) => (
            <li key={t.id} className={`${t.id === selected ? 'on' : ''}${t.state === 'internalizing' ? ' working' : ''}${t.state === 'gained' ? ' new' : ''}`} onClick={() => pick(t.id)}>
              {t.state === 'internalizing' ? <span className='mark pct'>{t.percent}%</span> : <span className='mark' style={{ color: t.state === 'internalized' && thoughtType(t.effects) ? ATTR_COLOR[thoughtType(t.effects)!] : undefined }}>◆</span>}
              <span className='tn'>{t.name}</span>
            </li>
          ))}
          {view.total != null && view.total > mine.length && <li className='unknown'>{view.total - mine.length} more haven&apos;t come to you yet</li>}
        </ul>
      </div>
    </section>
  );
}

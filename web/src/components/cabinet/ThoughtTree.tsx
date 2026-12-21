'use client';

// Middle: the cabinet as the game shows it, mapped from your messages. The painting as a
// thermogram (listeningkit-templates' thermograph_orange LUT), the diamond lattice holding
// all 53 of the game's thoughts (the ones your messages turned up first, the rest fainter;
// it scrolls), and the list of them beside it.
import type React from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { cabinet, type Sort, type CabinetThought } from '~/store/cabinetSlice';
import { play } from '~/lib/audio';
import { thoughtPicture, thoughtType, ATTR_NAME, type Attr } from '~/lib/thoughts';
import { ATTR_COLOR } from '~/lib/rules';
import Prism from '~/components/game/Prism';

// Columns' centres and their stagger, in percent of the lattice's width (the game's layout).
const COL_X = [17, 50, 83];
const COL_OFF = [0.8, 0, 0.45];
const STEP = 31; // row to row
const rank = (a: string | null) => (a ? ['int', 'psy', 'fys', 'mot'].indexOf(a) : 4);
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
  const rank = (t: CabinetThought) => (t.state === 'internalizing' ? 0 : t.state === 'internalized' ? 1 : 2);
  return [...list].sort((a, b) =>
    sort === 'az' ? a.name.localeCompare(b.name)
    : sort === 'date' ? String(b.gainedAt ?? '').localeCompare(String(a.gainedAt ?? '')) || b.strength - a.strength
    : rank(a) - rank(b) || b.strength - a.strength,
  );
}

export default function ThoughtTree() {
  const { view, selected, sort } = useAppSelector((s) => s.cabinet);
  const dispatch = useAppDispatch();
  if (!view) return <section className='tree' />;
  const known = view.thoughts; // all of them: found in your messages first, then the rest
  // The lattice as the game draws it: three staggered columns of diamonds. Thoughts go in by
  // type (the attribute their bonuses feed: Intellect, Psyche, Physique, Motorics), strongest
  // first, filling down each column; the rest of the twelve slots stay empty.
  const order = [...known].sort((a, b) => Number(b.discovered) - Number(a.discovered) || rank(thoughtType(a.effects)) - rank(thoughtType(b.effects)) || b.strength - a.strength);
  const rows = Math.max(4, Math.ceil(order.length / 3));
  // Row by row across the three columns, so the found ones sit at the top.
  const slots = Array.from({ length: rows * 3 }, (_, i) => {
    const c = i % 3, r = Math.floor(i / 3);
    return { t: order[i] as CabinetThought | undefined, x: COL_X[c], y: 14 + (r + COL_OFF[c]) * STEP };
  });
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
      <Prism lut='/luts/thermograph_orange.cube' />
      <i className='cross a' aria-hidden />
      <i className='cross b' aria-hidden />
      <div className='lattice-scroll'>
      <div className='lattice' style={{ aspectRatio: `100 / ${height}` }}>
        <svg className='links' viewBox={`0 0 100 ${height}`} preserveAspectRatio='none' aria-hidden>
          {links.map(([i, j], k) => (
            // Drawn in once both its cards are revealed (their slotIn delays, plus the reveal).
            <polyline key={k} pathLength={1} points={thread(slots[i].x, slots[i].y, slots[j].x, slots[j].y, i * 7 + j)} style={{ '--d': `${Math.max(i, j) * 40 + 750}ms` } as React.CSSProperties} />
          ))}
        </svg>
        {slots.map(({ t, x, y }, i) => {
          const type = t ? thoughtType(t.effects) : null;
          return (
            <button
              key={i}
              className={`slot${t ? ' full' : ''}${t && !t.discovered ? ' faint' : ''}${t && t.id === selected ? ' on' : ''}`}
              onClick={() => t && pick(t.id)}
              disabled={!t}
              title={t ? `${t.name}${type ? ` (${ATTR_NAME[type as Attr]})` : ''}` : undefined}
              style={{ left: `${x}%`, top: `${(y / height) * 100}%`, '--i': i, '--c': type ? ATTR_COLOR[type] : '#e8dcc4' } as React.CSSProperties}
            >
              <span className='diamond'>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {t ? <img src={thoughtPicture(t.id)} alt='' /> : <i className='x' />}
              </span>
              {t && <span className='slot-name'>{t.name}</span>}
            </button>
          );
        })}
      </div>
      </div>
      <div className='list'>
        <div className='sort'>
          {SORTS.map(([k, label]) => (
            <button key={k} className={sort === k ? 'on' : ''} onClick={() => dispatch(cabinet.sortBy(k))}>
              {label}
            </button>
          ))}
        </div>
        <ul>
          {sorted(known, sort).sort((a, b) => Number(b.discovered) - Number(a.discovered)).map((t, i) => (
            <li key={t.id} style={{ '--i': i } as React.CSSProperties} className={`${t.id === selected ? 'on' : ''}${t.state === 'internalizing' ? ' working' : ''}${t.state ? ' mine' : ''}${t.discovered ? '' : ' faint'}`} onClick={() => pick(t.id)}>
              <span className='mark' style={{ color: thoughtType(t.effects) ? ATTR_COLOR[thoughtType(t.effects)!] : undefined }}>◆</span>
              <span className='tn'>{t.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

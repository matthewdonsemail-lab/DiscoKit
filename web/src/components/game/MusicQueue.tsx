'use client';

// The player opened up: the big cover and album, where it is in the song, how loud, and the queue.
// A song in the queue plays when you press it; its handle drags it (or the arrow keys do),
// and it can be put next or taken out.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAppDispatch, useAppSelector } from '~/store/hooks';
import { settings } from '~/store/settingsSlice';
import { jumpTo, moveSong, musicState, musicTime, nextUp, resetQueue, seekMusic, shuffleQueue, takeOut, watchMusic } from '~/lib/music';
import { play } from '~/lib/audio';

const NONE = musicState();
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const Icon = ({ d }: { d: string }) => <svg viewBox='0 0 16 16' aria-hidden='true'><path d={d} /></svg>;

function Seek() {
  const [{ time, length }, setNow] = useState(musicTime);
  const [held, setHeld] = useState<number | null>(null); // where you're dragging it to
  useEffect(() => {
    const t = setInterval(() => setNow(musicTime()), 250);
    return () => clearInterval(t);
  }, []);
  const at = held ?? time;
  const drop = () => { if (held !== null) seekMusic(held); setNow({ time: at, length }); setHeld(null); };
  return (
    <div className='seek'>
      <span>{clock(at)}</span>
      <input type='range' aria-label='Where in the song' aria-valuetext={`${clock(at)} of ${clock(length)}`} min={0} max={length || 1} step={1} value={Math.min(at, length || 1)} disabled={!length} style={{ '--v': length ? at / length : 0 } as React.CSSProperties} onChange={(e) => setHeld(Number(e.target.value))} onPointerUp={drop} onKeyUp={drop} onBlur={drop} />
      <span>{length ? clock(length) : '-:--'}</span>
    </div>
  );
}

function Volume() {
  const dispatch = useAppDispatch();
  const music = useAppSelector((s) => s.settings.volumes.music);
  return (
    <label className='loud'>
      <Icon d='M2 6h3l4-3.5v11L5 10H2zM11 5.2l1-1a5.4 5.4 0 0 1 0 7.6l-1-1a4 4 0 0 0 0-5.6z' />
      <input type='range' aria-label='Music volume' min={0} max={1} step={0.01} value={music} style={{ '--v': music } as React.CSSProperties} onChange={(e) => dispatch(settings.setVolume({ which: 'music', value: Number(e.target.value) }))} />
      <span>{Math.round(music * 100)}</span>
    </label>
  );
}

export default function MusicQueue({ onHold }: { onHold: (on: boolean) => void }) {
  const { songs, at, tags, playing, changed } = useSyncExternalStore(watchMusic, musicState, () => NONE);
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; by: number } | null>(null);
  const song = songs[at];
  // It opens on the song that's playing.
  useEffect(() => {
    const l = list.current, on = l?.querySelector<HTMLElement>('.on');
    if (l && on) l.scrollTop = on.offsetTop - l.clientHeight / 3;
  }, []);

  const grab = (from: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    const l = list.current, row = e.currentTarget.closest('li');
    if (e.button || !l || !row) return;
    e.preventDefault();
    const handle = e.currentTarget, high = row.offsetHeight, y0 = e.clientY, scroll0 = l.scrollTop;
    let y = y0, to = from;
    handle.setPointerCapture(e.pointerId);
    onHold(true);
    const place = () => {
      const by = y - y0 + l.scrollTop - scroll0;
      to = Math.max(0, Math.min(songs.length - 1, from + Math.round(by / high)));
      setDrag({ from, to, by });
    };
    // Held at the top or bottom edge, the list scrolls on under it.
    const roll = setInterval(() => {
      const r = l.getBoundingClientRect();
      const past = y < r.top + 24 ? y - r.top - 24 : y > r.bottom - 24 ? y - r.bottom + 24 : 0;
      if (past) { l.scrollTop += Math.max(-14, Math.min(14, past / 3)); place(); }
    }, 16);
    const onMove = (m: PointerEvent) => { y = m.clientY; place(); };
    const end = (keep: boolean) => () => {
      clearInterval(roll);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', drop);
      handle.removeEventListener('pointercancel', cancel);
      setDrag(null);
      onHold(false);
      if (keep && to !== from) { moveSong(from, to); play('pick'); }
    };
    const drop = end(true), cancel = end(false);
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', drop);
    handle.addEventListener('pointercancel', cancel);
  };
  const nudge = (i: number) => (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    moveSong(i, i + by);
  };
  // While one's dragged, the ones it passes make room for it.
  const shift = (i: number): React.CSSProperties | undefined => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translateY(${drag.by}px)` };
    if (i > drag.from && i <= drag.to) return { transform: 'translateY(-100%)' };
    if (i < drag.from && i >= drag.to) return { transform: 'translateY(100%)' };
    return undefined;
  };
  const tap = (f: () => void) => () => { play('hover'); f(); };
  if (!song) return null;
  const album = tags[song.file]?.album;
  return (
    <div className='more'>
      <div className={`art${song.cover ? '' : ' none'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {song.cover && <img src={song.cover} alt='' />}
        {album && <p>{album}</p>}
      </div>
      <Seek />
      <header>
        <h3>Queue</h3>
        <small>{at + 1} of {songs.length}</small>
        <button className='word' onClick={tap(shuffleQueue)} disabled={songs.length < 3}>Shuffle</button>
        {changed && <button className='word' onClick={tap(resetQueue)} title='Every song in the folder, in its own order'>Reset</button>}
      </header>
      <ol ref={list} className={drag ? 'dragging' : ''}>
        {songs.map((s, i) => (
          <li key={s.file} className={`${i === at ? 'on' : ''}${drag?.from === i ? ' held' : ''}`} style={shift(i)}>
            <button className='grip' onPointerDown={grab(i)} onKeyDown={nudge(i)} aria-label={`Move ${s.title}: up and down arrows`} title='Drag to move it'>
              <span>{i === at ? <Icon d={playing ? 'M4 2.5v11L13 8z' : 'M4 3h3v10H4zM9 3h3v10H9z'} /> : i + 1}</span>
              <Icon d='M3 4h10v1.5H3zM3 7.25h10v1.5H3zM3 10.5h10V12H3z' />
            </button>
            <button className='pick-song' onClick={() => jumpTo(i)} aria-current={i === at || undefined} title={s.artist ? `${s.title} – ${s.artist}` : s.title}>{s.title}</button>
            {!!tags[s.file]?.seconds && <span className='long'>{clock(tags[s.file].seconds)}</span>}
            <span className='does'>
              {i !== at && <button onClick={tap(() => nextUp(s.file))} aria-label={`Play ${s.title} next`} title='Play next'><Icon d='M2 3h8v1.5H2zM2 6.5h8V8H2zM2 10h5v1.5H2zM11 7v3H9l3 4 3-4h-2V7z' /></button>}
              <button onClick={tap(() => takeOut(s.file))} disabled={songs.length < 2} aria-label={`Take ${s.title} out of the queue`} title='Take it out (the file stays)'><Icon d='M4.1 3 8 6.9 11.9 3 13 4.1 9.1 8l3.9 3.9-1.1 1.1L8 9.1 4.1 13 3 11.9 6.9 8 3 4.1z' /></button>
            </span>
          </li>
        ))}
      </ol>
      <Volume />
    </div>
  );
}

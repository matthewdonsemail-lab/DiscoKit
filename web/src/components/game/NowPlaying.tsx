'use client';

// The music playing, floating over the painting's top left: its cover, the song, who it's by, how far
// in it is, and back, pause and next. Point at it, or press the song, and it opens: more about the song,
// and the queue (MusicQueue.tsx). The songs are whatever's in data/music (lib/music.ts).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { musicAt, musicState, startMusic, step, toggleMusic, watchMusic } from '~/lib/music';
import { play } from '~/lib/audio';
import { Bone } from './Bone';
import MusicQueue from './MusicQueue';
import './music.css';

const NONE = musicState();
const Icon = ({ d }: { d: string }) => <svg viewBox='0 0 16 16' aria-hidden='true'><path d={d} /></svg>;

export default function NowPlaying() {
  const { songs, at, playing, loaded, missing, folder } = useSyncExternalStore(watchMusic, musicState, () => NONE);
  const bar = useRef<HTMLElement>(null);
  const card = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const soon = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false); // a song is being dragged: it stays open
  // The mouse on it opens it, and off it, after a moment, shuts it again.
  const point = (on: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(soon.current);
    const settle = () => {
      if (!on && (held.current || card.current?.contains(document.activeElement) && document.activeElement?.matches(':focus-visible'))) return;
      setOpen(on);
    };
    soon.current = setTimeout(settle, on ? 160 : 380);
  };
  const hold = useCallback((on: boolean) => {
    held.current = on;
    // Let go of outside it: shut, as if the mouse had just left.
    if (!on) soon.current = setTimeout(() => { if (card.current && !card.current.matches(':hover') && matchMedia('(hover: hover)').matches) setOpen(false); }, 380);
  }, []);
  useEffect(() => () => clearTimeout(soon.current), []);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!card.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [open]);
  useEffect(() => startMusic(), []);
  useEffect(() => {
    const draw = () => { if (bar.current) bar.current.style.transform = `scaleX(${musicAt()})`; };
    draw();
    if (!playing) return;
    const t = setInterval(draw, 500);
    return () => clearInterval(t);
  }, [playing, at]);
  if (!loaded) return missing ? null : <aside className='music' role='status' aria-label='Loading your music'><div className='now'><div className='song'><b><Bone w='9.5em' /></b><small><Bone w='6em' /></small></div></div></aside>;
  const song = songs[at];
  const press = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    play('hover');
    f();
    if (e.detail) e.currentTarget.blur(); // a mouse press: Space goes back to CONTINUE
  };
  return (
    <aside
      ref={card}
      className={`music${playing ? ' playing' : ''}${open && song ? ' open' : ''}`}
      aria-label='Music'
      onPointerEnter={point(true)}
      onPointerLeave={point(false)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation(); // only this shuts, not what's being said
        setOpen(false);
        card.current?.querySelector<HTMLElement>('.song')?.focus();
      }}
    >
      <div className='now'>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {song?.cover && <img className='cover' key={song.cover} src={song.cover} alt='' />}
      <button className='song' key={song?.file ?? ''} disabled={!song} aria-expanded={open} title={open ? undefined : 'The song and the queue'} onClick={(e) => { clearTimeout(soon.current); setOpen(!open); if (e.detail) e.currentTarget.blur(); }}>
        <b>{song ? song.title : 'No music yet'}</b>
        <small>{song ? song.artist || `${at + 1} of ${songs.length}` : `Put songs in data/music${folder && `/${folder}`}`}</small>
      </button>
      {song && (
        <div className='keys-row'>
          <button onClick={press(() => step(-1))} title='Back' aria-label='Back'><Icon d='M3 3h2v10H3zM13 3v10L6 8z' /></button>
          <button className='go' onClick={press(toggleMusic)} title={playing ? 'Pause' : 'Play'} aria-label={playing ? 'Pause' : 'Play'}><Icon d={playing ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M4 2.5v11L13 8z'} /></button>
          <button onClick={press(() => step(1))} title='Next' aria-label='Next'><Icon d='M11 3h2v10h-2zM3 3v10l7-5z' /></button>
        </div>
      )}
      </div>
      {open && song && <MusicQueue onHold={hold} />}
      {song && <i className='bar' ref={bar} />}
    </aside>
  );
}

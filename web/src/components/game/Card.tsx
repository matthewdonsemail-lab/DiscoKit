'use client';

// The game's card, for everything that comes up over the page: a strip of film between two
// steel rails, its frame numbers along the top, the title painted across it in a torn band.
import { useEffect, useRef } from 'react';
import './card.css';

type Props = {
  title: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClose?: () => void; // Escape, the cross, or a press beside it
  bare?: boolean; // on its own, with nothing dimmed behind it
  onKeyDown?: (e: React.KeyboardEvent) => void;
  children: React.ReactNode;
};

export default function Card({ title, className = '', style, onClose, bare = false, onKeyDown, children }: Props) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current?.contains(document.activeElement)) (el.current?.querySelector<HTMLElement>('[data-first]') ?? el.current)?.focus({ preventScroll: true });
  }, []);
  const card = (
    <div ref={el} className={`card-film ${className}`} style={style} role='dialog' aria-modal='true' tabIndex={-1}>
      <header className='card-head'>
        <h2>{title}</h2>
      </header>
      {onClose && <button className='card-x' onClick={onClose} aria-label='Close'>✕</button>}
      {children}
    </div>
  );
  if (bare) return card;
  const keys = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') return; // the game's own
    if (onClose) e.stopPropagation();
    if (e.key === 'Escape' && onClose) return onClose();
    onKeyDown?.(e);
  };
  return (
    <div className='card-screen' onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }} onKeyDown={keys}>
      {card}
    </div>
  );
}

// "Are you sure?", as a card: what it does, going ahead, and leaving it.
export function Ask({ title, body, yes, no = 'Leave it', onYes, onNo }: { title: string; body: string; yes: string; no?: string; onYes: () => void; onNo: () => void }) {
  return (
    <Card title={title} className='ask' onClose={onNo}>
      <p className='card-text'>{body}</p>
      <button className='card-go' data-first onClick={onYes}>{yes}</button>
      <button className='card-no' onClick={onNo}>{no}</button>
    </Card>
  );
}

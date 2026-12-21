'use client';

// How much each skill and thought gets to speak (data/weights.json through /api/weights):
// 0 never, 1 as it comes, up to 3 a lot. Loaded once, saved a moment after each change.
import { useEffect, useRef, useState } from 'react';

export type WeightRow = { id: string; name: string; cls?: string; weight: number };
export type WeightData = { skills: WeightRow[]; thoughts: WeightRow[] };

export const weightLabel = (w: number) => (w === 0 ? 'muted' : w === 1 ? 'as it comes' : `×${w}`);

export function useWeights() {
  const [data, setData] = useState<WeightData | null>(null);
  const save = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    fetch('/api/weights').then((r) => r.json()).then(setData).catch(() => setData({ skills: [], thoughts: [] }));
  }, []);
  const send = (next: WeightData) => {
    const map = (rows: WeightRow[]) => Object.fromEntries(rows.map((r) => [r.id, r.weight]));
    return fetch('/api/weights', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ skills: map(next.skills), thoughts: map(next.thoughts) }) });
  };
  const set = (kind: keyof WeightData, id: string, weight: number) => {
    if (!data) return;
    const next = { ...data, [kind]: data[kind].map((r) => (r.id === id ? { ...r, weight } : r)) };
    setData(next);
    if (save.current) clearTimeout(save.current);
    save.current = setTimeout(() => send(next), 350);
  };
  const reset = (kind: keyof WeightData) => {
    if (!data) return;
    const next = { ...data, [kind]: data[kind].map((r) => ({ ...r, weight: 1 })) };
    setData(next);
    send(next);
  };
  // Every weight at random, from a quarter up to 3, in quarters; none muted.
  const randomize = (kind: keyof WeightData) => {
    if (!data) return;
    const next = { ...data, [kind]: data[kind].map((r) => ({ ...r, weight: (1 + Math.floor(Math.random() * 12)) / 4 })) };
    setData(next);
    send(next);
  };
  return { data, set, reset, randomize };
}

// One slider: 0 to 3 in quarters; double-click puts it back to as it comes.
export function WeightSlider({ row, colour, onChange }: { row: WeightRow; colour: string; onChange: (w: number) => void }) {
  return (
    <label className={`weight${row.weight === 0 ? ' muted' : ''}`} style={{ '--v': row.weight / 3, '--c': colour } as React.CSSProperties}>
      <span className='who'>{row.name}</span>
      <input type='range' min={0} max={3} step={0.25} value={row.weight} onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => onChange(1)} title='Double-click: as it comes' />
      <span className='x'>{weightLabel(row.weight)}</span>
    </label>
  );
}

'use client';
// Text as the game shows it, with two things woven in: every URL or domain becomes a link
// (in the red of a red check), and every person he talks to who's named gets their profile
// picture inline before the name (from log's database, via /api/people and /api/avatar).
import { Fragment, useEffect, useState } from 'react';

type Person = { key: string; exact: boolean; label: string; hash: string };
let known: Person[] | null = null;
let loading: Promise<Person[]> | null = null;
let matcher: RegExp | null = null;
const listeners = new Set<() => void>();

function load() {
  loading ??= fetch('/api/people')
    .then((r) => r.json())
    .catch(() => [])
    .then((list: Person[]) => {
      known = list;
      const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      matcher = list.length ? new RegExp(`(?<![\\w@/.-])(${list.map((p) => esc(p.key)).join('|')})(?![\\w-])`, 'gi') : null;
      listeners.forEach((f) => f());
      return list;
    });
  return loading;
}

function usePeople() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    if (!known) load();
    return () => void listeners.delete(f);
  }, []);
  return known;
}

const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|ai|app|dev|co|xyz|gg|me|so|sh|tv|uk|vn|ca|us|fm|to|run|site|store|shop|tech|cloud|link|page|pages\.dev|vercel\.app)(?:\/[^\s<>"'`]*)?\b/gi;

function withPeople(text: string, key: string) {
  if (!matcher || !known) return [text];
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(matcher)) {
    const hit = m[1];
    const p = known.find((x) => (x.exact ? x.key === hit : x.key.toLowerCase() === hit.toLowerCase()));
    if (!p) continue;
    out.push(text.slice(last, m.index));
    out.push(
      <span key={`${key}p${m.index}`} className='person' title={p.label}>
        <img src={`/api/avatar/${p.hash}`} alt='' loading='lazy' onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
        {hit}
      </span>,
    );
    last = m.index! + hit.length;
  }
  out.push(text.slice(last));
  return out;
}

export default function RichText({ text }: { text: string }) {
  usePeople();
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of String(text).matchAll(URL_RE)) {
    let url = m[0].replace(/[.,;:!?)\]]+$/, '');
    if (/^\d/.test(url) && !url.startsWith('http')) continue; // 1.5.com-like numbers
    parts.push(...withPeople(text.slice(last, m.index), `t${last}`));
    const href = url.startsWith('http') ? url : `https://${url}`;
    parts.push(
      <a key={`u${m.index}`} className='link' href={href} target='_blank' rel='noreferrer noopener' onClick={(e) => e.stopPropagation()}>
        {url}
      </a>,
    );
    last = m.index! + url.length;
  }
  parts.push(...withPeople(text.slice(last), `t${last}`));
  return <>{parts.map((p, i) => <Fragment key={i}>{p}</Fragment>)}</>;
}

'use client';

// INFO, for one skill: what your own messages say around its subject. How much you bring it
// up and whether that's changing, who with, the latest you said and heard, and what was
// promised around it (engine/stats/around.ts).
import { useEffect, useState } from 'react';
import { Bones } from '~/components/game/Bone';

type Quote = { text: string; at: string; to: string | null; platform: string };
type Vow = { text: string; who: string | null; at: string };
type Around = {
  messages: number; about: number;
  months: { month: string; share: number }[];
  people: { name: string; you: number; them: number }[];
  words: { word: string; n: number }[];
  said: Quote[]; heard: Quote[]; youPromised: Vow[]; theyPromised: Vow[];
};

const monthName = (m: string, long = false) => new Date(`${m}-15`).toLocaleDateString('en-GB', { month: long ? 'long' : 'short' });
const dated = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

export default function SkillAround({ id, name }: { id: string; name: string }) {
  const [got, setGot] = useState<{ id: string; around: Around | null } | null>(null);
  useEffect(() => {
    let gone = false;
    fetch(`/api/skill?id=${id}&around=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((r: { around?: Around } | null) => { if (!gone) setGot({ id, around: r?.around ?? null }); })
      .catch(() => { if (!gone) setGot({ id, around: null }); });
    return () => { gone = true; };
  }, [id]);
  if (got?.id !== id) return <div className='sp-wait'><p>Reading your messages…</p><Bones widths={[94, 78, 100, 86, 52]} /></div>;
  const a = got.around;
  if (!a) return <p className='sp-wait'>There are no messages here to read. The local game reads yours from log.</p>;
  if (!a.about) return <p className='sp-wait'>You haven&apos;t written about anything {name} listens for.</p>;

  // Lately (this month and the one before) against the months before them.
  const lately = mean(a.months.slice(-2).map((m) => m.share));
  const before = mean(a.months.slice(0, -2).map((m) => m.share));
  const by = before > 0 && a.months.length > 3 ? Math.round((lately / before - 1) * 100) : null;
  const top = Math.max(...a.months.map((m) => m.share), 0.1);
  const peak = a.months.find((m) => m.share === top);
  const quote = (q: Quote, mine: boolean) => <blockquote key={q.text}>{q.text}<cite>{mine ? (q.to ? `to ${q.to}` : 'you') : (q.to ?? 'someone')} · {q.platform} · {dated(q.at)}</cite></blockquote>;
  const vow = (v: Vow) => <blockquote key={v.text + v.at}>{v.text}<cite>{v.who ?? 'someone'} · {dated(v.at)}</cite></blockquote>;

  return (
    <div className='sp-around sp-body'>
      <p>
        <b>{a.about.toLocaleString('en-GB')}</b> of your {a.messages.toLocaleString('en-GB')} messages touch its subject.
        {by != null && (Math.abs(by) < 10 ? <> You bring it up <b>as much as ever</b>.</> : <> Lately you bring it up <b>{Math.abs(by)}% {by > 0 ? 'more' : 'less'}</b> than before.</>)}
      </p>
      {a.months.length > 2 && (
        <div className='months' role='img' aria-label={`Share of your messages, by month: ${a.months.map((m) => `${monthName(m.month)} ${m.share}%`).join(', ')}`}>
          {a.months.map((m) => (
            <span key={m.month} title={`${monthName(m.month, true)}: ${m.share}% of your messages`} className={m === peak ? 'peak' : ''}>
              <em>{m === peak ? `${m.share}%` : ''}</em>
              <i style={{ height: `${Math.max(3, (m.share / top) * 46)}px` }} />
              <small>{monthName(m.month).slice(0, 1)}</small>
            </span>
          ))}
        </div>
      )}
      {a.people.length > 0 && (
        <>
          <h5>Who it comes up with</h5>
          <ul className='who'>
            {a.people.map((p) => <li key={p.name}><span>{p.name}</span><span>you {p.you} · them {p.them}</span></li>)}
          </ul>
        </>
      )}
      {a.theyPromised.length > 0 && <><h5>They said they would</h5>{a.theyPromised.map(vow)}</>}
      {a.youPromised.length > 0 && <><h5>You said you would</h5>{a.youPromised.map(vow)}</>}
      {a.said.length > 0 && <><h5>You, lately</h5>{a.said.map((q) => quote(q, true))}</>}
      {a.heard.length > 0 && <><h5>Said to you</h5>{a.heard.map((q) => quote(q, false))}</>}
      {a.words.length > 0 && <><h5>The words that set it off</h5><p>{a.words.map((w) => `${w.word} (${w.n})`).join(', ')}</p></>}
    </div>
  );
}

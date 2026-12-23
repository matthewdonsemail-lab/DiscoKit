'use client';
import type { ToolCall } from '~/store/gameSlice';
import { useAppSelector } from '~/store/hooks';
import { ATTR_COLOR, portrait } from '~/lib/rules';
import { thoughtPicture } from '~/lib/thoughts';
import { sectionOf } from '../../../../engine/prompt/cast.ts';
import RichText from './RichText';

// The thread's lines, in the game's own styling.
import type { Line } from '~/store/gameSlice';

export function LineView({ line, d }: { line: Line; d?: number }) {
  const style = d != null ? ({ '--d': `${d}ms` } as React.CSSProperties) : undefined;
  const fresh = d != null ? ' write-in' : '';
  const grey = line.greyed ? ' greyed' : '';
  // The line being heard: the one you went back to, or in a turn the one being spoken now.
  const heard = useAppSelector((s) => (s.game.cursor == null ? s.game.busy && line.kind === 'voice' && !line.greyed : s.game.cursor === line.key));
  const picked = heard ? ' cursor' : '';
  if (line.kind === 'you') {
    return (
      <p className={`line you${grey}${fresh}`} style={style}>
        {line.check && (
          <span className={line.check.cls}>
            [{line.check.skill} - {line.check.difficulty} {line.check.target}]{' '}
          </span>
        )}
        {line.text}
      </p>
    );
  }
  if (line.kind === 'thought') {
    return (
      <p className={`thoughtrec${grey}${fresh}`} style={style}>
        <span className='thoughtname'>
          Thought {line.stage.toLowerCase()}: {line.name}
        </span>
        {line.effects.length > 0 && <span className='fx'>{line.effects.join(' · ')}</span>}
        <span className='thoughttext'><RichText text={line.text || 'Still putting itself into words. Look for it in your Thought Cabinet.'} /></span>
      </p>
    );
  }
  if (line.kind === 'context')
    return (
      <details className={`line context${fresh}`} style={style}>
        <summary>
          Looked up {line.calls.length} {line.calls.length === 1 ? 'thing' : 'things'} first
        </summary>
        {line.calls.map((c) => (
          <details key={c.id} className='call'>
            <summary>{c.doing ?? c.what}</summary>
            <p className='cmd'>{c.what}</p>
            {c.result && <p className='out'>{c.result}{(c.size ?? 0) > c.result.length ? '\n…' : ''}</p>}
          </details>
        ))}
      </details>
    );
  // A voice off doing something by itself, while the others talk.
  if (line.kind === 'job') {
    const { who, call } = line;
    return (
      <details className={`line job${call.result ? ' done' : ''}${grey}${fresh}`} style={style}>
        <summary>
          <img src={portrait(who.id)} alt='' />
          <span><b className={who.cls}>{who.name.toUpperCase()}</b> {call.doing}</span>
        </summary>
        <p className='cmd'>{call.what}</p>
        {call.result && <p className='out'>{call.result}{(call.size ?? 0) > call.result.length ? '\n…' : ''}</p>}
      </details>
    );
  }
  if (line.kind === 'made') return <Work text={line.text} by={line.who} className={`line work${grey}${fresh}`} style={style} />;
  // Written into the ledger: what this turn settled, announced.
  if (line.kind === 'remembered')
    return (
      <div className={`line remembered${fresh}`} style={style}>
        <span className='head'>Remembered</span>
        {line.items.map((x, i) => (
          <span key={i} className='fact'><RichText text={x} /></span>
        ))}
      </div>
    );
  if (line.kind === 'plan')
    return (
      <>
        <Work text={sectionOf(line.text, 'THE WORK')} className={`line work${grey}${fresh}`} style={style} />
        <PlanTree text={line.text} who={line.who ?? []} calls={line.calls ?? []} className={`line ptree${fresh}`} style={style} />
      </>
    );
  if (line.kind === 'timing') return <TimingTree total={line.total} steps={line.steps} className={`line ptree ttree${fresh}`} style={style} />;
  if (line.kind === 'note') return <p className={`line note${fresh}`} style={style}>{line.text}</p>;
  return (
    <p className={`line${grey}${picked}${fresh}`} style={style} data-audio={line.audio || undefined} data-cls={line.cls} data-id={line.id} data-key={line.key}>
      <span className={line.cls}>{line.who.toUpperCase()}</span> <span className='check'>[{line.check}]</span> — <RichText text={line.text} />
    </p>
  );
}

// What he asked for, done: the turn's finished work, open on the page above the voices. Each
// "- " line is one item, its name first; a drafted message under it, set apart to be read.
function Work({ text, by, className, style }: { text: string; by?: { name: string; cls: string }; className: string; style?: React.CSSProperties }) {
  if (!text || /^\(?none\b/i.test(text)) return null;
  const items: string[] = [];
  for (const raw of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (/^[-*•·]\s+/.test(raw) || !items.length) items.push(raw.replace(/^[-*•·]\s+/, ''));
    else items[items.length - 1] += ` ${raw}`;
  }
  return (
    <div className={className} style={style}>
      <span className='head'>Done for you{by && <> by <b className={by.cls}>{by.name}</b></>}</span>
      {items.map((x, i) => {
        const [said, draft] = x.split(/\s*\bDraft:\s*/);
        const name = /^(.{2,90}?)\s*(\((?:Telegram|X|Twitter|Discord|Instagram|Slack|LinkedIn|Reddit|Facebook|Gmail)\b[^)]*\))\s*:\s*/.exec(said!);
        return (
          <div key={i} className='item'>
            {name && <span className='who'><b>{name[1]!.replace(/\*\*/g, '')}</b> {name[2]!.slice(1, -1)}</span>}
            <span className='said'><RichText text={name ? said!.slice(name[0].length) : said!} /></span>
            {draft && <span className='draft'><RichText text={draft.replace(/^["“]|["”]\.?$/g, '')} /></span>}
          </div>
        );
      })}
    </div>
  );
}

// The thinking behind a turn as a trace: a tree of folders, each heading a branch that opens
// and closes, its points the leaves, all joined by lines.
function PlanTree({ text, who, calls, className, style }: { text: string; who: { id: string; name: string; cls: string }[]; calls: ToolCall[]; className: string; style?: React.CSSProperties }) {
  const parts: { head: string; rows: string[] }[] = [];
  for (const raw of text.replace(/\*\*/g, '').split('\n')) {
    const m = raw.match(/^\s*#*\s*([A-Z][A-Z' ]{3,40}):\s*(.*)$/);
    if (m) parts.push({ head: m[1].trim(), rows: m[2].trim() ? [m[2].trim()] : [] });
    else if (raw.trim()) (parts.at(-1) ?? (parts.push({ head: 'NOTES', rows: [] }), parts[0])).rows.push(raw.trim());
  }
  // The finished work has its own card, above.
  const shown = parts.filter((p) => p.head !== 'THE WORK');
  // A heading's body: bullets each become a leaf; running prose stays one leaf.
  const leaves = (rows: string[]) => {
    const out: string[] = [];
    for (const r of rows) {
      if (/^[-*•·]\s+|^\d+[.)]\s+/.test(r) || !out.length) out.push(r.replace(/^[-*•·]\s+|^\d+[.)]\s+/, ''));
      else out[out.length - 1] += ` ${r}`;
    }
    return out;
  };
  const speaker = (r: string) => {
    const lower = r.toLowerCase();
    const w = who.find((x) => lower.startsWith(x.name.toLowerCase())) ?? who.find((x) => lower.includes(x.name.toLowerCase()));
    if (!w) return { w: null, point: r };
    return { w, point: r.slice(lower.indexOf(w.name.toLowerCase()) + w.name.length).replace(/^\s*(\([^)]*\))?\s*[:—–-]\s*/, '') };
  };
  return (
    <details className={className} style={style}>
      <summary><span className='tw' />The thinking behind this turn</summary>
      <ul>
        {calls.length > 0 && (
          <li>
            <details className='lookups'>
              <summary><span className='tw' />what it looked up<span className='count'>{calls.length}</span></summary>
              <ul>
                {calls.map((c) => (
                  <li key={c.id} className='leaf call'>
                    <details>
                      <summary><span className='tw' />{c.doing || c.what}</summary>
                      <p className='cmd'>{c.what}</p>
                      {c.result && <p className='out'>{c.result}{(c.size ?? 0) > c.result.length ? '\n…' : ''}</p>}
                    </details>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        )}
        {shown.map((p, i) => (
          <li key={i}>
            <details open className={p.head === 'THE ANSWER' ? 'answer' : undefined}>
              <summary><span className='tw' />{p.head.toLowerCase()}<span className='count'>{leaves(p.rows).length > 1 ? leaves(p.rows).length : ''}</span></summary>
              <ul>
                {leaves(p.rows).map((r, k) => {
                  if (p.head === 'THE SPEAKERS' || p.head === 'THE EXCHANGE') {
                    const { w, point } = speaker(r);
                    return (
                      <li key={k} className='leaf who'>
                        {w && <img src={w.id.startsWith('thought:') ? thoughtPicture(w.id.slice(8)) : portrait(w.id)} alt='' />}
                        <span>{w && <b className={w.cls}>{w.name.toUpperCase()}</b>} <RichText text={point} /></span>
                      </li>
                    );
                  }
                  return <li key={k} className='leaf'><span><RichText text={r} /></span></li>;
                })}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </details>
  );
}

// Where a turn's time went, as the same kind of trace as the plan: folders for each stage
// (getting ready, thinking with its lookups under the round that asked for them, writing,
// the voices), each step with its time and a bar for its share of the turn.
type Step = { label: string; ms: number; detail?: string; voice?: boolean; who?: { id: string; name: string; cls: string }; page?: boolean };
function TimingTree({ total, steps, className, style }: { total: number; steps: Step[]; className: string; style?: React.CSSProperties }) {
  const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
  type Node = { step: Step; kids: Step[] };
  const ready: Step[] = [], floor: Step[] = [], jobs: Step[] = [], voices: Step[] = [], writing: Step[] = [], page: Step[] = [], untimed: Step[] = [];
  const rounds: Node[] = [];
  let thinkingAll: Step | null = null;
  for (const x of steps) {
    if (x.page) page.push(x);
    else if (x.label.startsWith('Job: ')) jobs.push(x);
    else if (x.label.startsWith('The open floor')) floor.push(x);
    else if (x.label === 'Unaccounted for') untimed.push(x);
    else if (x.voice || /^Voice \d/.test(x.label)) voices.push(x);
    else if (/^(Thinking|SubQ), round \d/.test(x.label)) rounds.push({ step: x, kids: [] });
    else if (x.label.startsWith('Lookup')) (rounds.at(-1)?.kids ?? ready).push(x);
    else if (/^Thinking it through/.test(x.label)) thinkingAll = x;
    else if (x.label.startsWith('SubQ')) writing.push(x);
    else ready.push(x);
  }
  const thinkingMs = thinkingAll?.ms ?? rounds.reduce((n, r) => n + r.step.ms + r.kids.reduce((m, k) => m + k.ms, 0), 0);
  const looks = rounds.reduce((n, r) => n + r.kids.length, 0);
  const lastVoice = Math.max(0, ...voices.map((x) => x.ms));
  const thinkingIsWriting = !thinkingAll && rounds.length > 0; // the old one-pass turns: rounds wrote the lines
  // Who did the step: the speaker's portrait and name in its colour for a voice, SubQ's mark
  // for SubQ's own steps, the local model's for the meaning match.
  const actor = (x: Step) => {
    if (x.who) return <img className='face' src={x.who.id.startsWith('thought:') ? thoughtPicture(x.who.id.slice(8)) : portrait(x.who.id)} alt='' />;
    if (/^(SubQ|Thinking|round \d)/i.test(x.label)) return <span className='mark subq' role='img' aria-label='SubQ' title='SubQ' />;
    if (/MiniLM|meaning/i.test(x.label)) return (
        // A low-poly hexagon: the local model (MiniLM) that matches by meaning.
        <svg className='mark local' viewBox='0 0 24 24' role='img' aria-label='local model, MiniLM'>
          <title>local model (MiniLM)</title>
          <polygon points='12,2 20.7,7 20.7,17 12,22 3.3,17 3.3,7' />
          <polyline points='3.3,7 12,12 20.7,7' />
          <polyline points='12,12 12,22' />
          <polyline points='12,2 12,12' className='faint' />
          <polyline points='3.3,17 12,12 20.7,17' className='faint' />
        </svg>
      );
    return null;
  };
  const named = (x: Step) => {
    const label = x.label.replace(/^(?:Lookup|Job):\s*/, '').replace(/^Voice \d+:\s*/, '');
    if (!x.who) return label;
    const at = label.lastIndexOf(x.who.name);
    return at < 0 ? label : <>{label.slice(0, at)}<b className='nm' style={{ color: ATTR_COLOR[x.who.cls] }}>{x.who.name.toUpperCase()}</b>{label.slice(at + x.who.name.length)}</>;
  };
  const leaf = (x: Step, k: number | string) => (
    <li key={k} className={`leaf step${x.who ? ' voiced' : ''}`}>
      <span className='row'><b>{sec(x.ms)}</b>{actor(x)}{named(x)}</span>
      <i className='bar' style={{ width: `${Math.min(100, (x.ms / Math.max(1, total)) * 100)}%`, ...(x.who && ATTR_COLOR[x.who.cls] ? { background: `linear-gradient(90deg, ${ATTR_COLOR[x.who.cls]}, ${ATTR_COLOR[x.who.cls]}55)` } : {}) }} />
      {x.detail && <span className='detail'>{x.detail}</span>}
    </li>
  );
  const folder = (title: string, ms: number | null, body: React.ReactNode, key: string, open = false) => (
    <li key={key}>
      <details open={open}>
        <summary><span className='tw' />{title}{ms != null && <span className='count'>{sec(ms)}</span>}</summary>
        <ul>{body}</ul>
      </details>
    </li>
  );
  return (
    <details className={className} style={style}>
      <summary>
        <span className='tw' />{page[0] ? `First voice after ${sec(page[0].ms)}, all done in ${sec(total)}` : `Took ${sec(total)}`}
        {thinkingMs > 0 && <span className='count'>· {thinkingIsWriting ? 'SubQ' : 'thinking'} {sec(thinkingMs)}{looks ? `, ${looks} lookups` : ''}</span>}
        {lastVoice > 0 && <span className='count'>· voices done {sec(lastVoice)} after the first line</span>}
      </summary>
      <ul>
        {page.length > 0 && folder('What you waited', null, page.map(leaf), 'page', true)}
        {ready.length > 0 && folder('Getting ready', ready.reduce((n, x) => n + x.ms, 0), ready.map(leaf), 'ready')}
        {rounds.length > 0 &&
          folder(thinkingIsWriting ? 'SubQ, looking up and writing' : 'Thinking it through', thinkingMs, rounds.map((r, i) =>
            r.kids.length
              ? folder(`${r.step.label.replace(/^(Thinking|SubQ), /, '')}, ${r.kids.length} ${r.kids.length === 1 ? 'lookup' : 'lookups'}`, r.step.ms + r.kids.reduce((n, k) => n + k.ms, 0), [leaf({ ...r.step, label: 'SubQ deciding what to look up' }, 'r'), ...r.kids.map((k, n) => leaf(k, n))], `r${i}`)
              : leaf({ ...r.step, label: r.step.label.replace(/^(Thinking|SubQ), /, '') }, `r${i}`),
          ), 'think', true)}
        {writing.length > 0 && folder('Writing the lines', writing.reduce((n, x) => n + x.ms, 0), writing.map(leaf), 'write', true)}
        {floor.length > 0 && folder('The voices on their own', floor.reduce((n, x) => n + x.ms, 0), [...floor, ...jobs].map(leaf), 'floor')}
        {voices.length > 0 && folder('The voices', lastVoice, voices.map(leaf), 'voices', true)}
        {untimed.map(leaf)}
      </ul>
    </details>
  );
}

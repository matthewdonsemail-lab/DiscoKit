'use client';

// A tool call as it's read: what was run, laid out and coloured, and what came back under it as
// what it is (lib/toolView.ts works out which). A few lines of each show by themselves; the step
// opens the rest.
import type { ToolCall } from '~/store/gameSlice';
import { askOf, gotOf, linesIn, peek, type Block, type CodeLine } from '~/lib/toolView';
import MediaView from './MediaView';
import RichText from './RichText';

const ASK = 4, GOT = 5; // lines shown before it's opened

function Code({ lines, bad }: { lines: CodeLine[]; bad?: boolean }) {
  return (
    <code className={`tv-code${bad ? ' bad' : ''}${lines.some((l) => l.n) ? ' numbered' : ''}${lines.some((l) => l.mark) ? ' marked' : ''}`}>
      {lines.map((l, i) => (
        <span key={i} className={`ln${l.mark === '+' ? ' in' : l.mark === '-' ? ' gone' : ''}`} style={l.deep ? { marginLeft: `${Math.min(l.deep, 8) * 1.3}em` } : undefined}>
          {l.n && <i className='n'>{l.n}</i>}
          {l.toks.map((t, j) => (t.c ? <span key={j} className={`t-${t.c}`}>{t.t}</span> : t.t))}
          {'\n'}
        </span>
      ))}
    </code>
  );
}

function Shown({ b }: { b: Block }) {
  if (b.kind === 'code') return <Code lines={b.lines} bad={b.bad} />;
  if (b.kind === 'head') return <p className={`tv-head${b.text ? '' : ' bare'}`}>{b.text}</p>;
  if (b.kind === 'text') return <div className='tv-text'>{b.lines.map((l, i) => <p key={i}>{l.trim() ? <RichText text={l} /> : ' '}</p>)}</div>;
  if (b.kind === 'rows') return (
    <div className='tv-rows'><table><tbody>{b.cells.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={c.length <= 16 ? 'short' : undefined}>{c}</td>)}</tr>)}</tbody></table></div>
  );
  return (
    <ul className='tv-list'>
      {b.items.map((x, i) => <li key={i}>{x.tag && <i className='id'>{x.tag}</i>}<span>{x.name && <b>{x.name}</b>}<RichText text={x.text.replace(/\*\*(.+?)\*\*/g, '$1')} /></span></li>)}
    </ul>
  );
}

export default function ToolView({ call, open, onOpen }: { call: ToolCall; open: boolean; onOpen: () => void }) {
  const ask = askOf(call.name, call.args, call.what);
  const got = call.result ? gotOf(call.name, call.args, call.result) : [];
  const asked = ask.block ? [ask.block] : [];
  const hidden = open ? 0 : Math.max(0, linesIn(asked) - ASK) + Math.max(0, linesIn(got) - GOT);
  const cut = (call.size ?? 0) - (call.result?.length ?? 0);
  return (
    <div className={`tv${open ? ' open' : ''}`}>
      <div className='tv-ask'>
        <span className='tv-tag'>{ask.tag}</span>
        {(ask.title || ask.note) && <span className='tv-title'>{ask.title}{ask.note && <em>{ask.note}</em>}</span>}
        {(open ? asked : peek(asked, ASK)).map((b, i) => <Shown key={i} b={b} />)}
      </div>
      {got.length > 0 && (
        <div className='tv-got'>
          {(open ? got : peek(got, GOT)).map((b, i) => <Shown key={i} b={b} />)}
          {open && cut > 0 && <p className='tv-cut'>{cut.toLocaleString()} more characters went back that aren&apos;t shown here</p>}
        </div>
      )}
      {call.media && <MediaView media={call.media} />}
      {(hidden > 0 || open) && <button type='button' className='tv-more' aria-expanded={open} onClick={onOpen}>{open ? 'Show less' : `${hidden} more line${hidden === 1 ? '' : 's'}`}</button>}
    </div>
  );
}

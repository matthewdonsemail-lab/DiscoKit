'use client';

// The chat box: the last numbered option, what you type yourself.
import { useEffect, useRef } from 'react';
import { game, type ContextInfo } from '~/store/gameSlice';
import { useAppSelector, useAppStore } from '~/store/hooks';
import { play } from '~/lib/audio';
import { runTurn } from '~/lib/turn';

export default function ChatBox() {
  const n = useAppSelector((s) => s.game.options.length) + 1;
  const busy = useAppSelector((s) => s.game.busy);
  const store = useAppStore();
  const ctx = useAppSelector((s) => s.game.context);
  // How full the context is, on load; after that each turn sends it.
  useEffect(() => {
    fetch('/api/context').then((r) => r.json()).then((c) => store.dispatch(game.setContext(c))).catch(() => {});
  }, [store]);
  const ref = useRef<HTMLTextAreaElement>(null);
  // It grows with what you type, one line to start.
  const grow = () => {
    const t = ref.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = `${t.scrollHeight}px`;
  };
  const submit = () => {
    const t = ref.current;
    const text = t?.value.trim();
    if (!t || !text || busy) return;
    t.value = '';
    grow();
    play('pick');
    runTurn(store, { say: text });
  };
  return (
    <form className='chat' onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className='opt'>
        <span className='n'>{n}. - </span>
        <textarea
          ref={ref}
          rows={1}
          placeholder='Say something yourself…'
          onInput={grow}
          onKeyDown={(e) => {
            if (e.key.length === 1 || e.key === 'Backspace') play('type');
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button type='submit' className='say' disabled={busy} title='Say it (Enter)'>
          Say <kbd>↵</kbd>
        </button>
      </div>
      {ctx && <ContextMeter c={ctx} />}
    </form>
  );
}

// Under the chat box: the tokens sent to SubQ each turn, and how far from compaction.
const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1000)}k`);
function ContextMeter({ c }: { c: ContextInfo }) {
  const used = Math.min(1, c.total / c.compactAt);
  const title = `Sent to SubQ each turn: ${c.fixed.toLocaleString()} fixed (your conversations and the skills' lines)${c.summary ? ` + ${c.summary.toLocaleString()} summary of ${c.compacted} earlier turns` : ''} + ${c.turns.toLocaleString()} for this thread's last ${c.turnCount} turns.${c.lastPrompt ? ` Last turn's biggest request: ${c.lastPrompt.toLocaleString()}.` : ''} Compacts at ${c.compactAt.toLocaleString()}; the window is ${c.window.toLocaleString()}.`;
  return (
    <div className='ctx' title={title}>
      <span className='bar'>
        <i style={{ width: `${used * 100}%` }} className={used > 0.85 ? 'near' : ''} />
      </span>
      <span className='nums'>
        <span>
          Context <b>{k(c.total)}</b>
          {c.compacted > 0 && <> · {c.compacted} turns summarised</>}
        </span>
        <span>{c.untilCompaction > 0 ? <><b>{k(c.untilCompaction)}</b> to compaction</> : 'Compacts next turn'}</span>
      </span>
    </div>
  );
}

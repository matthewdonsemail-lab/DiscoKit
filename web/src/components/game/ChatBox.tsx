'use client';

// The chat box: the last numbered option, what you type yourself.
import { useEffect, useRef, useState } from 'react';
import { game, type ContextInfo } from '~/store/gameSlice';
import { useAppSelector, useAppStore } from '~/store/hooks';
import { play } from '~/lib/audio';
import { runTurn, skip } from '~/lib/turn';
import { startDictation, type Dictation, type DictationState } from '~/lib/dictate';
import { STATIC_SITE } from '~/lib/demo/flag';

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
  // Dictation (lib/dictate.ts): the words go into the box as they're heard, after whatever
  // was typed before; click the mic again to stop, and the text stays to edit or send.
  const [mic, setMic] = useState<DictationState | null>(null);
  const [micWhy, setMicWhy] = useState('');
  const dictating = useRef<Dictation | null>(null);
  const before = useRef('');
  const stopMic = async () => {
    const d = dictating.current;
    dictating.current = null;
    if (d) await d.stop();
    setMic(null);
    ref.current?.focus();
  };
  const toggleMic = async () => {
    if (dictating.current || mic) return void stopMic();
    const t = ref.current;
    if (!t) return;
    before.current = t.value.trim();
    setMicWhy('');
    play('pick');
    try {
      dictating.current = await startDictation(
        (text) => {
          t.value = [before.current, text].filter(Boolean).join(' ');
          grow();
        },
        (s, why) => {
          setMic(s);
          if (why) setMicWhy(why);
        },
      );
    } catch (e) {
      setMic('error');
      setMicWhy((e as Error).message);
      dictating.current = null;
    }
  };
  const submit = async () => {
    if (dictating.current) await stopMic();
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
              // Nothing typed: Enter is CONTINUE, like anywhere else. Something typed: it's said.
              if (!e.currentTarget.value.trim() && !dictating.current) skip();
              else submit();
            }
          }}
        />
        {!STATIC_SITE && (
          <button
            type='button'
            className={`mic${mic ? ` ${mic}` : ''}`}
            onClick={toggleMic}
            title={mic === 'error' ? `Dictation failed: ${micWhy}` : mic === 'starting' ? 'Starting Parakeet…' : mic ? 'Stop dictating' : 'Dictate (Parakeet, on this computer)'}
            aria-pressed={!!mic && mic !== 'error'}
          >
            <svg viewBox='0 0 24 24' aria-hidden='true'><rect x='9' y='3' width='6' height='11' rx='3' /><path d='M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6' fill='none' /></svg>
          </button>
        )}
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

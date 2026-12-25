'use client';

// The chat box: the last numbered option, what you type yourself.
import { useEffect, useRef, useState } from 'react';
import { useAppSelector, useAppStore } from '~/store/hooks';
import { play } from '~/lib/audio';
import { cutIn, runTurn, skip } from '~/lib/turn';
import { startDictation, type Dictation, type DictationState } from '~/lib/dictate';
import { STATIC_SITE } from '~/lib/demo/flag';

// What's in the box is kept until it's said, so a refresh doesn't lose it.
const DRAFT = 'discokitDraft';
const keepDraft = (text: string) => {
  try {
    if (text) localStorage.setItem(DRAFT, text);
    else localStorage.removeItem(DRAFT);
  } catch {}
};

export default function ChatBox() {
  const n = useAppSelector((s) => s.game.options.length) + 1;
  const busy = useAppSelector((s) => s.game.busy);
  const store = useAppStore();
  const ref = useRef<HTMLTextAreaElement>(null);
  // It grows with what you type, one line to start.
  const grow = () => {
    const t = ref.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = `${t.scrollHeight}px`;
    keepDraft(t.value);
  };
  useEffect(() => {
    const t = ref.current;
    try {
      const kept = localStorage.getItem(DRAFT);
      if (t && kept && !t.value) t.value = kept;
    } catch {}
    grow();
  }, []);
  const talking = useAppSelector((s) => !!s.game.think?.spoke);
  // Sent when nobody could take it: it waits in the box, and is said once they've finished.
  const [waiting, setWaiting] = useState(false);
  const sending = useRef(false);
  // Dictation (lib/dictate.ts): the words go into the box as they're heard, after whatever
  // was typed before; click the mic again to stop, and the text stays to edit or send.
  const [mic, setMic] = useState<DictationState | null>(null);
  const [micWhy, setMicWhy] = useState('');
  // A browser only lends the microphone to this computer's own page; a phone's keyboard has one.
  const [canHear, setCanHear] = useState(false);
  useEffect(() => setCanHear(!!navigator.mediaDevices?.getUserMedia), []);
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
    if (sending.current) return;
    sending.current = true; // the mic takes a moment to stop: a second Enter doesn't send twice
    if (dictating.current) await stopMic().catch(() => {});
    sending.current = false;
    const t = ref.current;
    const text = t?.value.trim();
    if (!t || !text) return;
    play('pick');
    if (store.getState().game.busy) {
      // They're still at it: it goes straight to whoever is working, who changes course, or to
      // the voices as they talk, who stop and answer. Only when nobody can take it yet does it
      // wait for them to finish.
      sending.current = true;
      const how = waiting ? 'later' : await cutIn(text);
      sending.current = false;
      if (how === 'later') return setWaiting(true);
      if (t.value.trim() === text) t.value = '';
      grow();
      if (how !== 'taken') await sayIt(t, text, how);
      return;
    }
    setWaiting(false);
    t.value = '';
    grow();
    await sayIt(t, text);
  };
  const sayIt = async (t: HTMLTextAreaElement, text: string, cut?: { id: string; heard: number }) => {
    if (await runTurn(store, { say: text, ...(cut ? { cut } : {}) })) return;
    // It never got an answer: back in the box, ahead of anything typed since.
    setWaiting(false);
    t.value = [text, t.value].filter(Boolean).join('\n');
    grow();
  };
  useEffect(() => {
    if (busy || !waiting) return;
    const t = setTimeout(submit, 60); // after a failed turn has put its own text back
    return () => clearTimeout(t);
  });
  return (
    <form className='chat' onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className='opt'>
        <span className='n'>{n}. - </span>
        <textarea
          ref={ref}
          rows={1}
          placeholder={talking ? 'Cut in, they\u2019ll answer you…' : busy ? 'Steer them while they work…' : 'Say something yourself…'}
          onInput={() => { grow(); setWaiting(false); }}
          onKeyDown={(e) => {
            if (e.ctrlKey || e.metaKey) return; // a shortcut, not typing
            if (e.key === 'Escape') return e.currentTarget.blur(); // back to the keys
            if (e.key.length === 1 || e.key === 'Backspace') play('type');
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              // Nothing typed: Enter is CONTINUE, like anywhere else. Something typed: it's said.
              if (!e.currentTarget.value.trim() && !dictating.current) skip();
              else submit();
            }
          }}
        />
        {!STATIC_SITE && canHear && (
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
        <button type='submit' className='say' title={talking ? 'Cut in on them now (Enter)' : busy ? 'Say it to them now, while they work (Enter)' : 'Say it (Enter)'}>
          Say <kbd>↵</kbd>
        </button>
      </div>
      {waiting && <p className='says-next'>You&apos;ll say this once they&apos;ve finished. Change it to hold it back.</p>}
    </form>
  );
}

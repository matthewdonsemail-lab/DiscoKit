'use client';

// The last card: you're ready. Play starts the thread (a new one opens with a voice).
import Image from 'next/image';
import { useAppSelector } from '~/store/hooks';
import { WEB } from '~/lib/demo/flag';
import WebSetup from './WebSetup';

export default function Ready({ onPlay }: { onPlay: () => void }) {
  const log = useAppSelector((s) => s.onboarding.log);
  return (
    <div className='ob-card ob-ready' role='dialog' aria-modal='true' aria-labelledby='ob-ready-title'>
      <Image className='ob-logo' src='/brand/discokit.png' width={2131} height={738} sizes='(max-width: 900px) 86vw, 760px' alt='DiscoKit' priority />
      <p className='ob-label'>You’re ready</p>
      <h2 id='ob-ready-title'>Say something. They’re listening.</h2>
      <p className='ob-body'>
        {log?.mode === 'local'
          ? 'Reading your life from log on this computer.'
          : log?.mode === 'hosted'
            ? 'Signed in with log: each turn searches your messages.'
            : 'When you send your first message, sign in with log so the skills have your life to read.'}
      </p>
      {WEB && log?.mode === 'hosted' ? (
        // The web version plays on your own SubQ key, under your own name: asked once, here.
        <WebSetup onSaved={() => location.reload()} />
      ) : (
        <button className='ob-primary' onClick={onPlay} autoFocus>
          Play <span aria-hidden>→</span>
        </button>
      )}
    </div>
  );
}

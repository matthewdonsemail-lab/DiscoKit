'use client';

// The last card: you're ready. Play starts the thread (a new one opens with a voice).
import Image from 'next/image';
import { useAppSelector } from '~/store/hooks';
import { WEB } from '~/lib/demo/flag';
import Card from '~/components/game/Card';
import WebSetup from './WebSetup';

export default function Ready({ onPlay }: { onPlay: () => void }) {
  const log = useAppSelector((s) => s.onboarding.log);
  return (
    <Card title='Say something. They’re listening.' className='ob-ready' bare>
      <Image className='ob-logo' src='/brand/discokit.png' width={2131} height={738} sizes='(max-width: 900px) 70vw, 340px' alt='DiscoKit' priority />
      <p className='card-text'>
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
        <button className='card-go' onClick={onPlay} data-first>
          Play
        </button>
      )}
    </Card>
  );
}

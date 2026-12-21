'use client';

// The web version, signed in: before the first turn, your own SubQ API key (SubQ Savant writes
// every turn on it) and your name (what the skills call you, and how log finds your messages).
// Both stay in this browser; the key only goes to SubQ with each turn.
import { useState } from 'react';
import { webSaveSetup, webSetup } from '~/lib/web/api';

export default function WebSetup({ onSaved }: { onSaved: () => void }) {
  const [initial] = useState(webSetup);
  const [key, setKey] = useState('');
  const [name, setName] = useState(initial.name);
  const ready = (initial.hasKey || key.trim()) && name.trim();
  return (
    <div className='ob-setup'>
      <label>
        <span>Your SubQ API key</span>
        <input type='password' value={key} placeholder={initial.hasKey ? '•••••••• (saved; type to replace)' : 'Paste it here'} autoComplete='off' spellCheck={false} onChange={(e) => setKey(e.target.value)} />
      </label>
      <label>
        <span>Your name</span>
        <input type='text' value={name} placeholder='What the skills call you' onChange={(e) => setName(e.target.value)} />
      </label>
      <p className='ob-hint'>Both stay in this browser. Your key only goes to SubQ, with each turn; every turn is on your SubQ account.</p>
      <button
        className='ob-primary'
        disabled={!ready}
        onClick={() => {
          webSaveSetup(key.trim(), name.trim());
          onSaved();
        }}
      >
        Play <span aria-hidden>→</span>
      </button>
    </div>
  );
}

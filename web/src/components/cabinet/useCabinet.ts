'use client';

// What you do in the cabinet: put a thought in a slot, forget one, open another slot. Each
// says why not, or null once it's done and the screen and your levels are up to date.
import { useCallback } from 'react';
import { useAppDispatch } from '~/store/hooks';
import { cabinet } from '~/store/cabinetSlice';
import { character } from '~/store/characterSlice';
import { play } from '~/lib/audio';

export function useCabinet() {
  const dispatch = useAppDispatch();
  const act = useCallback(async (url: string, body: object): Promise<string | null> => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ ok: false, error: 'Could not save' }));
    play(r.ok ? 'pointUp' : 'passiveFail');
    const [v, s] = await Promise.all(['/api/cabinet', '/api/stats'].map((u) => fetch(u).then((x) => x.json()).catch(() => null)));
    if (v) dispatch(cabinet.setView(v));
    if (s) dispatch(character.setStats(s));
    return r.ok ? null : r.error;
  }, [dispatch]);
  return {
    internalize: (id: string) => act('/api/cabinet/research', { id }),
    forget: (id: string) => act('/api/cabinet/forget', { id }),
    openSlot: () => act('/api/character', { slot: true }),
  };
}

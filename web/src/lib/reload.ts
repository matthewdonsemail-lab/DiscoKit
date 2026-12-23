// DiscoKit having changed itself and restarted, as the page hears of it (server/screens.ts).
// Each is announced once in each browser: the page itself loads again in the middle of it.
export type Reload = { id: string; title: string; changes: string[]; voice: string | null; line: string | null; state: 'ready' | 'restarting' | 'back'; downAt: string | null; backAt: string | null; said: boolean };

const SEEN = 'discokit.reloaded';

// Not announced here yet? Then it is now.
export function justReloaded(r: Reload): boolean {
  try {
    if (localStorage.getItem(SEEN) === r.id) return false;
    localStorage.setItem(SEEN, r.id);
  } catch {} // no storage: said again on the next load, for as long as it's recent
  return true;
}

export const secondsDown = (r: Reload): number | null => {
  const s = Math.round((Date.parse(r.backAt ?? '') - Date.parse(r.downAt ?? '')) / 1000);
  return s > 0 && s < 90 ? s : null; // longer is how long nobody was looking, not how long it took
};

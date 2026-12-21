// Is there log to read your life from? Asked of the server (log on this computer, or signed
// in to hosted log). Playing with neither opens the sign-in instead of sending anything.
import { onboarding, type LogStatus } from '~/store/onboardingSlice';
import type { AppStore } from '~/store';
import { DEMO } from '~/lib/demo/flag';
import { demoSignIn } from '~/lib/demo/api';

export async function refreshLog(store: AppStore): Promise<LogStatus | null> {
  const status = await fetch('/api/log/status', { cache: 'no-store' })
    .then((r) => r.json() as Promise<LogStatus>)
    .catch(() => null);
  if (status) store.dispatch(onboarding.setLog(status));
  return status;
}

// True when a turn can go: log is installed here or you're signed in. Otherwise the sign-in
// opens, saying why, and it's false.
export async function logReady(store: AppStore): Promise<boolean> {
  const status = store.getState().onboarding.log ?? (await refreshLog(store));
  if (status && status.mode !== 'none') return true;
  store.dispatch(onboarding.needLog());
  return false;
}

// Off to log's sign-in (and back to /api/log/callback).
// A full page load on purpose: the route redirects on to log's own site.
// eslint-disable-next-line @next/next/no-location-assign-relative-destination
export const signInWithLog = () => (DEMO ? demoSignIn() : location.assign('/api/log/signin'));

export async function signOutOfLog(store: AppStore): Promise<void> {
  const status = await fetch('/api/log/signout', { method: 'POST' }).then((r) => r.json() as Promise<LogStatus>).catch(() => null);
  if (status) store.dispatch(onboarding.setLog(status));
}

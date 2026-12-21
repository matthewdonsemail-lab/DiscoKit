'use client';

// The store, made once per page in the browser.
import { useRef } from 'react';
import { Provider } from 'react-redux';
import { makeStore, type AppStore } from '~/store';
import { DEMO, WEB } from '~/lib/demo/flag';
import { installDemoApi } from '~/lib/demo/api';
import { installWebApi } from '~/lib/web/api';

// The static builds answer their own /api calls before anything asks: the web version from the
// player's browser and their log (lib/web/api.ts), the demo from a made-up life (lib/demo/api.ts).
if (typeof window !== 'undefined') {
  if (WEB) installWebApi();
  else if (DEMO) installDemoApi();
}

export default function StoreProvider({ children }: { children: React.ReactNode }) {
  const store = useRef<AppStore | null>(null);
  store.current ??= makeStore();
  return <Provider store={store.current}>{children}</Provider>;
}

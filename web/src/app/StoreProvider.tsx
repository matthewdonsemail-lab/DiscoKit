'use client';

// The store, made once per page in the browser.
import { useRef } from 'react';
import { Provider } from 'react-redux';
import { makeStore, type AppStore } from '~/store';
import { DEMO } from '~/lib/demo/flag';
import { installDemoApi } from '~/lib/demo/api';

// The demo build answers its own /api calls (lib/demo/api.ts), before anything asks.
if (DEMO && typeof window !== 'undefined') installDemoApi();

export default function StoreProvider({ children }: { children: React.ReactNode }) {
  const store = useRef<AppStore | null>(null);
  store.current ??= makeStore();
  return <Provider store={store.current}>{children}</Provider>;
}

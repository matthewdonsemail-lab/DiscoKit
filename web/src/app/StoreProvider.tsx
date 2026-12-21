'use client';

// The store, made once per page in the browser.
import { useRef } from 'react';
import { Provider } from 'react-redux';
import { makeStore, type AppStore } from '~/store';

export default function StoreProvider({ children }: { children: React.ReactNode }) {
  const store = useRef<AppStore | null>(null);
  store.current ??= makeStore();
  return <Provider store={store.current}>{children}</Provider>;
}

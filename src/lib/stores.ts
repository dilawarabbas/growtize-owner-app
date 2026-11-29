import { useSyncExternalStore } from 'react';

/** Growtize's stores (ids as in Growtize: 1 Pansari, 2 Organic Kitchen, 3 Aansa). */
export const STORES = [
  { id: 1, name: 'Pansari' },
  { id: 2, name: 'Organic Kitchen' },
  { id: 3, name: 'Aansa' },
] as const;

export type StoreId = (typeof STORES)[number]['id'];

/** The store chosen on any tab applies to every tab (null = all stores). */
let current: StoreId | null = null;
const listeners = new Set<() => void>();

export function setStore(id: StoreId | null) {
  current = id;
  listeners.forEach((l) => l());
}

export function useStore(): [StoreId | null, (id: StoreId | null) => void] {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  return [value, setStore];
}

export function storeName(id: number | null | undefined): string {
  return STORES.find((s) => s.id === id)?.name ?? 'All stores';
}

'use client';
import { useCallback, useSyncExternalStore } from 'react';

/** Designs picked in the Product list for the next catalogue PDF. Kept on this device until cleared. */
const storageKey = 'tile-catalogue-pdf-basket-v1';
const changeEvent = 'tile-catalogue-pdf-basket';
const empty: string[] = [];
let cachedRaw: string | null = null;
let cachedIds: string[] = empty;

function read(): string[] {
  if (typeof window === 'undefined') return empty;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    return cachedIds;
  }
  if (raw === cachedRaw) return cachedIds;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedIds = Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : empty;
  } catch {
    cachedIds = empty;
  }
  return cachedIds;
}

export function setPdfBasket(next: string[] | ((current: string[]) => string[])) {
  const value = Array.from(new Set(typeof next === 'function' ? next(read()) : next));
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the basket then lasts only for this page.
    cachedRaw = JSON.stringify(value);
    cachedIds = value;
  }
  window.dispatchEvent(new Event(changeEvent));
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey) onChange();
  };
  window.addEventListener(changeEvent, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePdfBasket() {
  const ids = useSyncExternalStore(subscribe, read, () => empty);
  const toggle = useCallback(
    (id: string) => setPdfBasket((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id])),
    [],
  );
  const add = useCallback((more: string[]) => setPdfBasket((current) => [...current, ...more]), []);
  const remove = useCallback((less: string[]) => setPdfBasket((current) => current.filter((id) => !less.includes(id))), []);
  const clear = useCallback(() => setPdfBasket([]), []);
  return { ids, toggle, add, remove, clear, set: setPdfBasket };
}

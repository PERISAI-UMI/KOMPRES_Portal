'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'kompres:theme';
const THEME_EVENT = 'kompres:theme-change';

function readDomTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function subscribeTheme(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      const next: ThemeMode = event.newValue === 'light' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      callback();
    }
  };
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
}

function getServerThemeSnapshot(): ThemeMode {
  return 'dark';
}

export function applyThemeMode(next: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = next;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Abaikan jika penyimpanan dibatasi
  }

  // Sinkronkan warna bilah browser HP (theme-color) dari CSS custom property token
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    const computedBg = getComputedStyle(document.documentElement)
      .getPropertyValue('--color-bg')
      .trim();
    if (computedBg) {
      meta.content = computedBg;
    }
  }

  window.dispatchEvent(new Event(THEME_EVENT));
}

export function useTheme(): {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
} {
  const theme = useSyncExternalStore(subscribeTheme, readDomTheme, getServerThemeSnapshot);

  const setTheme = useCallback((next: ThemeMode) => {
    applyThemeMode(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const current = readDomTheme();
    applyThemeMode(current === 'dark' ? 'light' : 'dark');
  }, []);

  return { theme, setTheme, toggleTheme };
}

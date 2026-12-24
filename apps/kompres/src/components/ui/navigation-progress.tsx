'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Garis progres navigasi 2px warna accent di tepi paling atas layar.
 * Muncul seketika saat pengguna menekan tautan internal dan otomatis hilang
 * saat rute baru selesai dimuat.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [navigatingFrom, setNavigatingFrom] = useState<string | null>(null);

  const isNavigating = navigatingFrom !== null && navigatingFrom === routeKey;

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const rawHref = anchor.getAttribute('href') ?? '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        const destKey = `${dest.pathname}${dest.search}`;
        const currentKey = `${window.location.pathname}${window.location.search}`;
        if (destKey === currentKey) return;
        setNavigatingFrom(routeKey);
      } catch {
        // Abaikan URL tidak valid
      }
    }

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, [routeKey]);

  // Pengaman: hentikan jika navigasi dibatalkan/gagal dalam 10 detik
  useEffect(() => {
    if (!isNavigating) return;
    const timer = window.setTimeout(() => setNavigatingFrom(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [isNavigating]);

  if (!isNavigating) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-surface-2"
    >
      <div className="nav-progress-bar h-full w-full bg-accent" />
    </div>
  );
}

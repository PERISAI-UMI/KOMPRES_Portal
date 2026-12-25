'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconBell } from '@/components/icons';
import { Alert } from './alert';
import { Button } from './button';

export const NOTIFICATIONS_UPDATED_EVENT = 'kompres:notifications-updated';
const SEEN_STORAGE_KEY = 'kompres-seen-notif-ids';
const POLL_INTERVAL_MS = 60_000;

interface LiveNotificationPayload {
  unreadCount: number;
  latest: Array<{
    id_notifikasi: number;
    judul: string;
    isi: string;
    tautan: string | null;
    created_at: number;
  }>;
}

export function emitNotificationsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

function readSeenIds(): Set<number> {
  try {
    const raw = sessionStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((v): v is number => typeof v === 'number'));
  } catch {
    return new Set();
  }
}

function writeSeenIds(ids: Set<number>): void {
  try {
    const compact = Array.from(ids).slice(-50);
    sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Abaikan jika sessionStorage dibatasi
  }
}

/**
 * Hook ringan untuk:
 * 1. Memperbarui lencana jumlah notifikasi belum dibaca di header/sidebar.
 * 2. Menampilkan push toast in-app + Browser Notification API saat ada notifikasi baru.
 */
export function useLiveNotifications(enabled: boolean): number {
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const initializedRef = useRef(false);
  const pollInFlightRef = useRef(false);

  const poll = useCallback(async () => {
    if (!enabled || typeof window === 'undefined') return;
    if (document.visibilityState === 'hidden') return;
    if (pollInFlightRef.current) return;
    pollInFlightRef.current = true;

    try {
      const res = await fetch('/api/notifikasi/terbaru', {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) return;

      const data = (await res.json()) as LiveNotificationPayload;
      setUnreadCount(data.unreadCount ?? 0);

      const seen = readSeenIds();
      const latest = Array.isArray(data.latest) ? data.latest : [];

      if (!initializedRef.current) {
        initializedRef.current = true;
        // Pada muatan pertama sesi tab, catat ID eksisting agar tidak spam toast saat buka web
        if (seen.size === 0) {
          for (const item of latest) seen.add(item.id_notifikasi);
          writeSeenIds(seen);
          return;
        }
      }

      const newlyArrived = latest.filter((item) => !seen.has(item.id_notifikasi));
      if (newlyArrived.length === 0) return;

      for (const item of newlyArrived) {
        seen.add(item.id_notifikasi);
      }
      writeSeenIds(seen);

      // Tampilkan maksimal 2 toast terbaru agar layar tetap rapi
      for (const item of newlyArrived.slice(0, 2)) {
        const snippet = item.isi.length > 110 ? `${item.isi.slice(0, 107)}...` : item.isi;
        toast.info(item.judul, {
          description: snippet,
          duration: 7000,
          action: item.tautan
            ? {
                label: 'Buka',
                onClick: () => router.push(item.tautan!),
              }
            : undefined,
        });

        // Browser Push Notification jika pengguna sudah memberi izin
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          try {
            const browserNotif = new window.Notification(item.judul, {
              body: snippet,
              tag: `kompres-${item.id_notifikasi}`,
            });
            browserNotif.onclick = () => {
              window.focus();
              if (item.tautan) router.push(item.tautan);
            };
          } catch {
            // Abaikan bila lingkungan browser membatasi constructor Notification
          }
        }
      }
    } catch {
      // Gagal jaringan ringan: coba lagi di siklus berikutnya
    } finally {
      pollInFlightRef.current = false;
    }
  }, [enabled, router]);

  useEffect(() => {
    if (!enabled) return;

    const initialTimer = window.setTimeout(() => {
      void poll();
    }, 800);

    const interval = window.setInterval(() => {
      void poll();
    }, POLL_INTERVAL_MS);

    const handleRefresh = () => {
      void poll();
    };

    window.addEventListener('focus', handleRefresh);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleRefresh);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      window.removeEventListener('focus', handleRefresh);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleRefresh);
    };
  }, [enabled, poll]);

  return unreadCount;
}

/**
 * Panel opt-in untuk mengaktifkan Push Notification browser di halaman /notifikasi.
 */
export function BrowserNotificationToggle() {
  const [permission, setPermission] = useState<'unsupported' | NotificationPermission>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return window.Notification.permission;
  });

  async function handleEnable() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error('Browser perangkat ini belum mendukung notifikasi dorong.');
      return;
    }

    try {
      const result = await window.Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        toast.success('Notifikasi browser aktif. Anda akan menerima pemberitahuan langsung.');
        try {
          new window.Notification('Notifikasi Portal Kompres aktif', {
            body: 'Pembaruan hasil verifikasi dan pesan resmi akan tampil di sini.',
            tag: 'kompres-push-test',
          });
        } catch {
          // Abaikan jika browser blokir uji langsung
        }
      } else if (result === 'denied') {
        toast.warning(
          'Izin notifikasi ditolak browser. Aktifkan lewat pengaturan situs browser jika berubah pikiran.',
        );
      }
    } catch {
      toast.error('Gagal meminta izin notifikasi browser.');
    }
  }

  if (permission === 'unsupported') return null;

  if (permission === 'granted') {
    return (
      <Alert variant="success" title="Notifikasi browser aktif">
        Pembaruan verifikasi lomba, poin, dan pesan resmi akan muncul sebagai notifikasi dorong saat
        portal terbuka.
      </Alert>
    );
  }

  if (permission === 'denied') {
    return (
      <Alert variant="warning" title="Notifikasi browser diblokir">
        Browser memblokir notifikasi untuk situs ini. Anda tetap menerima notifikasi di kotak masuk
        dan toast dalam aplikasi.
      </Alert>
    );
  }

  return (
    <Alert
      variant="info"
      title="Aktifkan notifikasi dorong (Push Notification)"
      action={
        <Button type="button" variant="primary" size="sm" onClick={handleEnable}>
          <IconBell size={15} />
          <span>Aktifkan notifikasi browser</span>
        </Button>
      }
    >
      Terima pemberitahuan langsung di perangkat saat tahap lomba disetujui, ditolak, atau ada pesan
      resmi dari Kompres.
    </Alert>
  );
}

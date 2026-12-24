'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { IconCheck } from '@/components/icons';
import {
  Alert,
  BrowserNotificationToggle,
  Button,
  EmptyState,
  PageHeader,
  Pagination,
  buttonVariants,
  emitNotificationsUpdated,
  paginateItems,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatWita } from '@/lib/time';
import { markAllNotificationsRead, markNotificationRead } from '../actions';
import type { PortalNotificationItem } from '../queries';

interface InboxListProps {
  items: PortalNotificationItem[];
  unreadCount: number;
}

export function InboxList({ items, unreadCount }: InboxListProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);

  const paged = paginateItems(items, page, 10);

  function handleMarkRead(id: number) {
    setActionError(null);
    startTransition(async () => {
      try {
        const res = await markNotificationRead(id);
        if (!res.ok) {
          setActionError(res.error);
          toast.error(res.error);
          return;
        }
        toast.success('Notifikasi ditandai sudah dibaca.');
        emitNotificationsUpdated();
        router.refresh();
      } catch {
        const msg = 'Gagal memperbarui status notifikasi. Periksa koneksi lalu coba lagi.';
        setActionError(msg);
        toast.error(msg);
      }
    });
  }

  function handleMarkAllRead() {
    setActionError(null);
    startTransition(async () => {
      try {
        const res = await markAllNotificationsRead();
        if (!res.ok) {
          setActionError(res.error);
          toast.error(res.error);
          return;
        }
        toast.success('Semua notifikasi ditandai sudah dibaca.');
        emitNotificationsUpdated();
        router.refresh();
      } catch {
        const msg = 'Gagal menandai semua notifikasi. Coba beberapa saat lagi.';
        setActionError(msg);
        toast.error(msg);
      }
    });
  }

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Notifikasi"
        description={
          unreadCount > 0
            ? `${unreadCount} pesan belum dibaca.`
            : 'Semua pesan resmi dan pembaruan status verifikasi Anda tersimpan di sini.'
        }
        action={
          unreadCount > 0 ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isPending}
              onClick={handleMarkAllRead}
            >
              <IconCheck size={16} />
              <span>Tandai semua dibaca</span>
            </Button>
          ) : undefined
        }
      />

      <BrowserNotificationToggle />

      {actionError ? (
        <Alert variant="danger" title="Gagal memperbarui notifikasi" onDismiss={() => setActionError(null)}>
          {actionError}
        </Alert>
      ) : null}

      {items.length === 0 ? (
        <EmptyState message="Belum ada notifikasi di kotak masuk Anda." />
      ) : (
        <div className="space-y-4">
          <ul className="divide-y divide-border border-y border-border">
            {paged.items.map((item) => {
              const isUnread = item.dibaca_pada === null;
              return (
                <li
                  key={item.id_notifikasi}
                  className={cn(
                    'flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between',
                    isUnread && '-mx-4 bg-surface-1 px-4 sm:mx-0 sm:rounded-control',
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {isUnread ? (
                        <span className="rounded-chip border border-accent-border bg-accent-subtle px-2 py-0.5 text-xs font-bold text-accent-text">
                          Belum dibaca
                        </span>
                      ) : (
                        <span className="text-xs text-muted">Sudah dibaca</span>
                      )}
                      <span className="text-xs text-muted tabular-nums">
                        {formatWita(item.created_at)} WITA
                      </span>
                    </div>

                    <p className="font-display text-base font-bold text-text">{item.judul}</p>
                    <p className="max-w-[65ch] whitespace-pre-line text-sm text-muted">
                      {item.isi}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {item.tautan ? (
                      <Link
                        href={item.tautan}
                        onClick={() => {
                          if (isUnread) handleMarkRead(item.id_notifikasi);
                        }}
                        className={buttonVariants({ variant: 'primary', size: 'md' })}
                      >
                        Buka
                      </Link>
                    ) : null}

                    {isUnread ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        disabled={isPending}
                        onClick={() => handleMarkRead(item.id_notifikasi)}
                      >
                        Tandai dibaca
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          <Pagination
            page={paged.page}
            totalPages={paged.totalPages}
            totalItems={paged.total}
            pageSize={10}
            itemLabel="notifikasi"
            ariaLabel="Navigasi halaman notifikasi"
            onPageChange={setPage}
          />
        </div>
      )}
    </main>
  );
}

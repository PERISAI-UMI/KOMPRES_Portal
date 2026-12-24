'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { IconLogout } from '@/components/icons';

export function LogoutButton({ compact = false }: { compact?: boolean }) {
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      toast.info('Anda telah keluar dari portal.');
    } catch {
      toast.error('Sesi lokal ditutup.');
    } finally {
      // Muat ulang penuh disengaja agar cache router klien ikut bersih setelah sesi dihapus
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/masuk');
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      aria-label="Keluar dari portal"
      className={
        compact
          ? 'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-chip border border-border bg-bg text-muted transition-colors duration-150 hover:border-border-strong hover:text-text disabled:opacity-60'
          : 'inline-flex min-h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-control border border-border bg-bg px-3 text-xs font-bold text-muted transition-colors duration-150 hover:border-border-strong hover:bg-surface-2 hover:text-text disabled:opacity-60'
      }
    >
      <IconLogout size={16} />
      {compact ? <span className="sr-only">Keluar</span> : <span>{loading ? 'Keluar...' : 'Keluar'}</span>}
    </button>
  );
}

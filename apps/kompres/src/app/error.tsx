'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Alert, Button, buttonVariants } from '@/components/ui';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[portal-error]', error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-4 py-12">
      <Alert variant="danger" title="Terjadi kendala saat memuat halaman">
        <p>
          Permintaan tidak dapat diselesaikan karena gangguan sementara pada koneksi atau server.
          Coba muat ulang halaman ini beberapa saat lagi.
        </p>
        {error.digest ? (
          <p className="mt-2 text-xs text-muted tabular-nums">Kode rujukan: {error.digest}</p>
        ) : null}
      </Alert>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="primary" size="md" onClick={reset}>
          Coba muat ulang
        </Button>
        <Link href="/" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
          Kembali ke beranda
        </Link>
      </div>
    </main>
  );
}

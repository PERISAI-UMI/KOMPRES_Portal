'use client';

import { Toaster as SonnerToaster } from 'sonner';
import { useTheme } from '@/lib/theme';

/**
 * Pembungkus Sonner berbasis token (tanpa bayangan, tanpa gradient).
 * Pesan toast mengikuti copywriting: kata kerja sama dengan tombol pemicunya.
 */
export function Toaster() {
  const { theme } = useTheme();

  return (
    <SonnerToaster
      theme={theme}
      position="bottom-center"
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-full items-start gap-3 rounded-surface border border-border-strong bg-surface-2 px-4 py-3 text-sm text-text',
          title: 'font-bold text-text',
          description: 'text-xs text-muted',
          success: 'border-success',
          error: 'border-danger',
          actionButton:
            'min-h-9 rounded-control bg-accent px-3 text-xs font-bold text-on-accent',
          cancelButton:
            'min-h-9 rounded-control border border-border bg-surface-3 px-3 text-xs font-bold text-text',
        },
      }}
    />
  );
}

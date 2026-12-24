'use client';

import type { ReactNode } from 'react';
import { Drawer } from 'vaul';
import { IconClose } from '@/components/icons';
import { cn } from '@/lib/cn';

export interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  trigger?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Bottom sheet berbasis Vaul untuk pemilih anggota, kategori, dan filter di HP.
 * Sesuai tokens: surface-2 + border-strong + radius sheet (20px), tanpa blur atau bayangan.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  trigger,
  children,
  className,
}: BottomSheetProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <Drawer.Trigger asChild>{trigger}</Drawer.Trigger> : null}
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-bg/80" />
        <Drawer.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] max-w-lg flex-col rounded-t-sheet border-t border-x border-border-strong bg-surface-2 text-text outline-none',
            className,
          )}
        >
          <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-chip bg-border-strong" />

          <div className="flex items-start justify-between gap-3 border-b border-border px-5 pt-4 pb-3">
            <div className="min-w-0 space-y-1">
              <Drawer.Title className="font-display text-lg font-bold text-text">
                {title}
              </Drawer.Title>
              {description ? (
                <Drawer.Description className="text-sm text-muted">
                  {description}
                </Drawer.Description>
              ) : null}
            </div>
            <Drawer.Close
              aria-label="Tutup panel"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-border bg-surface-3 text-text hover:border-border-strong"
            >
              <IconClose />
            </Drawer.Close>
          </div>

          <div className="overflow-y-auto px-5 pt-4 pb-6">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

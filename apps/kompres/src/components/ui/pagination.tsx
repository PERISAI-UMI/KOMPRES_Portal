'use client';

import Link from 'next/link';
import { IconChevronLeft, IconChevronRight } from '@/components/icons';
import { cn } from '@/lib/cn';
import { buttonVariants } from './button';

export const DEFAULT_PAGE_SIZE = 10;

export interface PaginatedSlice<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

/**
 * Memotong array menjadi 1 halaman dengan aman (clamp halaman ke 1..totalPages).
 */
export function paginateItems<T>(
  allItems: readonly T[],
  requestedPage: number,
  pageSize = DEFAULT_PAGE_SIZE,
): PaginatedSlice<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const total = allItems.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage || 1)), totalPages);
  const startOffset = (page - 1) * safeSize;
  const items = allItems.slice(startOffset, startOffset + safeSize);

  return {
    items,
    page,
    pageSize: safeSize,
    total,
    totalPages,
    startIndex: total === 0 ? 0 : startOffset + 1,
    endIndex: total === 0 ? 0 : startOffset + items.length,
  };
}

/**
 * Menghasilkan daftar nomor halaman ringkas dengan elipsis (maks 7 slot).
 */
export function buildPageNumbers(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');

  pages.push(totalPages);
  return pages;
}

export interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize?: number;
  itemLabel?: string;
  ariaLabel?: string;
  onPageChange?: (nextPage: number) => void;
  getPageHref?: (nextPage: number) => string;
  className?: string;
}

export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  itemLabel = 'data',
  ariaLabel = 'Navigasi halaman',
  onPageChange,
  getPageHref,
  className,
}: PaginationProps) {
  if (totalItems === 0 || totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);
  const pageSlots = buildPageNumbers(safePage, totalPages);

  const prevDisabled = safePage <= 1;
  const nextDisabled = safePage >= totalPages;

  function renderNavControl(
    targetPage: number,
    disabled: boolean,
    label: string,
    children: React.ReactNode,
  ) {
    if (disabled) {
      return (
        <span
          aria-disabled="true"
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'pointer-events-none opacity-45',
          )}
        >
          {children}
        </span>
      );
    }

    if (getPageHref) {
      return (
        <Link
          href={getPageHref(targetPage)}
          aria-label={label}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          {children}
        </Link>
      );
    }

    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => onPageChange?.(targetPage)}
        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
      >
        {children}
      </button>
    );
  }

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <p className="text-xs text-muted tabular-nums">
        Menampilkan <span className="font-bold text-text">{startIdx}–{endIdx}</span> dari{' '}
        <span className="font-bold text-text">{totalItems}</span> {itemLabel} (Halaman{' '}
        {safePage}/{totalPages})
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        {renderNavControl(
          safePage - 1,
          prevDisabled,
          'Halaman sebelumnya',
          <>
            <IconChevronLeft size={15} />
            <span className="hidden sm:inline">Sebelumnya</span>
          </>,
        )}

        <div className="flex items-center gap-1">
          {pageSlots.map((slot, idx) => {
            if (slot === 'ellipsis') {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  aria-hidden="true"
                  className="px-1.5 text-xs text-muted"
                >
                  ...
                </span>
              );
            }

            const isCurrent = slot === safePage;
            const classes = cn(
              'inline-flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-control border px-2.5 text-xs font-bold tabular-nums transition-colors duration-150',
              isCurrent
                ? 'border-accent bg-accent text-on-accent'
                : 'border-border bg-surface-1 text-text hover:border-border-strong hover:bg-surface-2',
            );

            if (getPageHref) {
              return (
                <Link
                  key={slot}
                  href={getPageHref(slot)}
                  aria-current={isCurrent ? 'page' : undefined}
                  aria-label={`Halaman ${slot}`}
                  className={classes}
                >
                  {slot}
                </Link>
              );
            }

            return (
              <button
                key={slot}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                aria-label={`Halaman ${slot}`}
                onClick={() => onPageChange?.(slot)}
                className={classes}
              >
                {slot}
              </button>
            );
          })}
        </div>

        {renderNavControl(
          safePage + 1,
          nextDisabled,
          'Halaman berikutnya',
          <>
            <span className="hidden sm:inline">Berikutnya</span>
            <IconChevronRight size={15} />
          </>,
        )}
      </div>
    </nav>
  );
}

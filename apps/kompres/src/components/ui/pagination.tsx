'use client';

import Link from 'next/link';
import { IconChevronLeft, IconChevronRight } from '@/components/icons';
import { cn } from '@/lib/cn';
import { DEFAULT_PAGE_SIZE, buildPageNumbers, resolvePageHref } from '@/lib/pagination';
import { buttonVariants } from './button';
export {
  DEFAULT_PAGE_SIZE,
  buildPageNumbers,
  paginateItems,
  resolvePageHref,
  type PaginatedSlice,
} from '@/lib/pagination';

export interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize?: number;
  itemLabel?: string;
  ariaLabel?: string;
  onPageChange?: (nextPage: number) => void;
  pageHrefTemplate?: string;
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
  pageHrefTemplate,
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

    if (pageHrefTemplate) {
      return (
        <Link
          href={resolvePageHref(pageHrefTemplate, targetPage)}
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

            if (pageHrefTemplate) {
              return (
                <Link
                  key={slot}
                  href={resolvePageHref(pageHrefTemplate, slot)}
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

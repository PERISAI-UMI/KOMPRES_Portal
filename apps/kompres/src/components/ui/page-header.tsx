import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconChevronLeft } from '@/components/icons';
import { cn } from '@/lib/cn';

export interface PageHeaderProps {
  title: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  action?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  backHref,
  backLabel = 'Kembali',
  action,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('space-y-2', className)}>
      {backHref ? (
        <Link
          href={backHref}
          className="inline-flex min-h-8 items-center gap-1 text-xs font-bold text-muted transition-colors duration-150 hover:text-text"
        >
          <IconChevronLeft size={16} />
          <span>{backLabel}</span>
        </Link>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-xl font-extrabold text-text sm:text-2xl">
            {title}
          </h1>
          {description ? (
            <p className="max-w-[65ch] text-sm text-muted">{description}</p>
          ) : null}
        </div>
        {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
      </div>
    </header>
  );
}

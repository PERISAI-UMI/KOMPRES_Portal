import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Button, buttonVariants } from './button';

export interface EmptyStateProps {
  message: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  className?: string;
}

/** Sesuai design_system.components.EmptyState: satu kalimat arah tindakan + satu tombol. */
export function EmptyState({
  message,
  actionLabel,
  actionHref,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-3.5 rounded-surface border border-border bg-surface-1 px-5 py-5',
        className,
      )}
    >
      <p className="max-w-[65ch] text-sm text-muted">{message}</p>
      {actionLabel && actionHref ? (
        <Link href={actionHref} className={buttonVariants({ variant: 'primary', size: 'md' })}>
          {actionLabel}
        </Link>
      ) : null}
      {actionLabel && !actionHref && onAction ? (
        <Button variant="primary" size="md" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

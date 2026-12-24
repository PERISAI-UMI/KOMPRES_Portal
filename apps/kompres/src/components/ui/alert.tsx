'use client';

import {
  IconAlertTriangle,
  IconBell,
  IconCircleCheck,
  IconClose,
  IconShieldAlert,
} from '@/components/icons';
import { cn } from '@/lib/cn';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const VARIANT_STYLES: Record<
  AlertVariant,
  { container: string; iconColor: string; titleColor: string }
> = {
  info: {
    container: 'border-border-strong bg-surface-1 text-text',
    iconColor: 'text-accent-text',
    titleColor: 'text-text',
  },
  success: {
    container: 'border-success bg-surface-1 text-text',
    iconColor: 'text-success',
    titleColor: 'text-success',
  },
  warning: {
    container: 'border-accent-border bg-accent-subtle text-text',
    iconColor: 'text-accent-text',
    titleColor: 'text-accent-text',
  },
  danger: {
    container: 'border-danger bg-surface-1 text-text',
    iconColor: 'text-danger',
    titleColor: 'text-danger',
  },
};

function renderVariantIcon(variant: AlertVariant) {
  if (variant === 'success') return <IconCircleCheck size={18} />;
  if (variant === 'warning') return <IconAlertTriangle size={18} />;
  if (variant === 'danger') return <IconShieldAlert size={18} />;
  return <IconBell size={18} />;
}

/**
 * Komponen pemberitahuan inline konsisten berbasis token (tanpa emoji/gradient).
 * Memakai role="alert" untuk galat/peringatan dan role="status" untuk info/sukses.
 */
export function Alert({
  variant = 'info',
  title,
  children,
  action,
  onDismiss,
  className,
}: AlertProps) {
  const styles = VARIANT_STYLES[variant];
  const role = variant === 'danger' || variant === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={cn(
        'flex items-start gap-3 rounded-surface border px-4 py-3 text-sm',
        styles.container,
        className,
      )}
    >
      <span aria-hidden="true" className={cn('mt-0.5 shrink-0', styles.iconColor)}>
        {renderVariantIcon(variant)}
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        {title ? (
          <p className={cn('font-display text-sm font-bold', styles.titleColor)}>{title}</p>
        ) : null}
        <div className="text-sm text-text">{children}</div>
        {action ? <div className="pt-1.5">{action}</div> : null}
      </div>

      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pemberitahuan"
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          <IconClose size={16} />
        </button>
      ) : null}
    </div>
  );
}

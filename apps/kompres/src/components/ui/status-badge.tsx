import { IconCircleCheck, IconCircleX, IconClock } from '@/components/icons';
import { cn } from '@/lib/cn';

export type VerificationStatus = 'menunggu' | 'terverifikasi' | 'ditolak';

export const VERIFICATION_STATUS_META: Record<
  VerificationStatus,
  { label: string; className: string }
> = {
  // Status 'menunggu' memakai netral (text-muted), bukan kuning, sesuai tokens.color.note
  menunggu: {
    label: 'Menunggu',
    className: 'border-border bg-surface-2 text-muted',
  },
  terverifikasi: {
    label: 'Terverifikasi',
    className: 'border-accent-border bg-accent-subtle text-accent-text',
  },
  ditolak: {
    label: 'Ditolak',
    className: 'border-danger bg-surface-2 text-danger',
  },
};

export interface StatusBadgeProps {
  status: VerificationStatus;
  className?: string;
}

/** Ikon + teks eksplisit agar status tidak hanya dibedakan oleh warna. */
export function StatusBadge({ status, className }: StatusBadgeProps) {
  const meta = VERIFICATION_STATUS_META[status];
  const Icon =
    status === 'terverifikasi'
      ? IconCircleCheck
      : status === 'ditolak'
        ? IconCircleX
        : IconClock;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-chip border px-2.5 py-1 text-xs font-bold',
        meta.className,
        className,
      )}
    >
      <Icon size={14} />
      <span>{meta.label}</span>
    </span>
  );
}

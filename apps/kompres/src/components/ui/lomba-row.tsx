import Link from 'next/link';
import { IconChevronRight, IconTrophy } from '@/components/icons';
import { cn } from '@/lib/cn';
import { StatusBadge, type VerificationStatus } from './status-badge';

export interface LombaRowProps {
  href: string;
  title: string;
  organizer?: string | null;
  level: string;
  category?: string | null;
  /** Teks sisa waktu (mis. '3 hari lagi', 'Hari ini', 'Ditutup') untuk daftar peluang. */
  timeRemainingText?: string;
  isUrgent?: boolean;
  isClosed?: boolean;
  /** Status tahap terakhir untuk daftar lomba saya. */
  status?: VerificationStatus;
  stageLabel?: string;
  className?: string;
}

/**
 * Baris daftar berpembatas border (bukan kartu identik berderet).
 * Tanpa pemisah middot ('A · B · C'): setiap informasi meta ditampilkan sebagai elemen terpisah.
 */
export function LombaRow({
  href,
  title,
  organizer,
  level,
  category,
  timeRemainingText,
  isUrgent = false,
  isClosed = false,
  status,
  stageLabel,
  className,
}: LombaRowProps) {
  const highlightIcon = status === 'terverifikasi' || isUrgent;

  return (
    <Link
      href={href}
      className={cn(
        'group -mx-2 flex min-h-16 items-center justify-between gap-3.5 rounded-control border-b border-border px-2 py-3.5 transition-colors duration-150 hover:bg-surface-1 active:bg-surface-2',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'hidden h-10 w-10 shrink-0 items-center justify-center rounded-chip border sm:flex',
          highlightIcon
            ? 'border-accent-border bg-accent-subtle text-accent-text'
            : 'border-border bg-surface-2 text-muted',
        )}
      >
        <IconTrophy size={17} />
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate font-display text-sm font-bold text-text group-hover:text-accent-text sm:text-base">
          {title}
        </p>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
          {organizer ? <span className="truncate">{organizer}</span> : null}
          <span className="rounded-chip border border-border bg-surface-2 px-2 py-0.5 text-text">
            {level}
          </span>
          {category ? <span>{category}</span> : null}
          {stageLabel ? <span>{stageLabel}</span> : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {status ? <StatusBadge status={status} /> : null}
        {timeRemainingText ? (
          <span
            className={cn(
              'text-xs font-bold tabular-nums',
              isClosed ? 'text-muted' : isUrgent ? 'text-accent-text' : 'text-text',
            )}
          >
            {timeRemainingText}
          </span>
        ) : null}
        <span className="text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-text">
          <IconChevronRight size={18} />
        </span>
      </div>
    </Link>
  );
}

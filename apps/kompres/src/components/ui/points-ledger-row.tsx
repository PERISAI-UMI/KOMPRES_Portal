import { IconCalendar, IconMedal, IconTrophy } from '@/components/icons';
import { cn } from '@/lib/cn';

export type PointSource = 'Kegiatan' | 'PDH' | 'Lomba';

export interface PointsLedgerRowProps {
  source: PointSource;
  description: string;
  dateLabel: string;
  points: number;
  detail?: string | null;
  className?: string;
}

export function formatSignedPoints(points: number): string {
  if (points > 0) return `+${points}`;
  return String(points);
}

/**
 * Baris buku besar poin gabungan (Kegiatan, PDH, Lomba).
 * Angka poin memakai tabular-nums; warna aksen untuk poin positif sesuai anti_slop.required.
 */
export function PointsLedgerRow({
  source,
  description,
  dateLabel,
  points,
  detail,
  className,
}: PointsLedgerRowProps) {
  const Icon = source === 'Lomba' ? IconTrophy : source === 'PDH' ? IconMedal : IconCalendar;

  return (
    <div
      className={cn(
        '-mx-2 flex items-center justify-between gap-3.5 rounded-control border-b border-border px-2 py-3.5 transition-colors duration-150 last:border-b-0 hover:bg-surface-2',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-chip border',
          source === 'Lomba'
            ? 'border-accent-border bg-accent-subtle text-accent-text'
            : 'border-border bg-surface-2 text-muted',
        )}
      >
        <Icon size={17} />
      </span>

      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="truncate text-sm font-bold text-text">{description}</p>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted">
          <span>{source}</span>
          <span>{dateLabel}</span>
          {detail ? <span className="truncate">{detail}</span> : null}
        </div>
      </div>

      <span
        className={cn(
          'shrink-0 font-display text-base font-extrabold tabular-nums sm:text-lg',
          points > 0 ? 'text-accent-text' : points < 0 ? 'text-danger' : 'text-muted',
        )}
      >
        {formatSignedPoints(points)}
      </span>
    </div>
  );
}

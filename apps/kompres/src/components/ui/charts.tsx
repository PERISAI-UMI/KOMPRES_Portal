import { computeSharePercent } from '@/lib/charts';
import { cn } from '@/lib/cn';

export type ChartTone = 'accent' | 'neutral' | 'muted' | 'success' | 'danger';

const TONE_BG: Record<ChartTone, string> = {
  accent: 'bg-accent',
  neutral: 'bg-border-strong',
  muted: 'bg-surface-3',
  success: 'bg-success',
  danger: 'bg-danger',
};

const TONE_TEXT: Record<ChartTone, string> = {
  accent: 'text-accent-text',
  neutral: 'text-text',
  muted: 'text-muted',
  success: 'text-success',
  danger: 'text-danger',
};

export interface MonthlyTrendDatum {
  key: string;
  label: string;
  primary: number;
  secondary?: number;
}

export interface MonthlyTrendChartProps {
  title: string;
  subtitle?: string;
  data: readonly MonthlyTrendDatum[];
  primaryLabel: string;
  secondaryLabel?: string;
  valueSuffix?: string;
  emptyHint?: string;
  className?: string;
}

/**
 * Grafik batang tren bulanan berbasis token (tanpa gradient, tanpa library berat).
 * Nilai angka ditampilkan langsung di atas batang agar terbaca tanpa perlu hover di HP.
 */
export function MonthlyTrendChart({
  title,
  subtitle,
  data,
  primaryLabel,
  secondaryLabel,
  valueSuffix = '',
  emptyHint,
  className,
}: MonthlyTrendChartProps) {
  const maxBar = Math.max(
    ...data.map((d) => Math.max(Math.max(0, d.primary), Math.max(0, d.secondary ?? 0))),
    0,
  );
  const grandTotal = data.reduce(
    (acc, d) => acc + Math.max(0, d.primary) + Math.max(0, d.secondary ?? 0),
    0,
  );
  const hasSecondary = Boolean(secondaryLabel);
  const yMid = maxBar > 0 ? Math.round(maxBar / 2) : 0;

  return (
    <section
      aria-label={title}
      className={cn(
        'space-y-5 rounded-surface border border-border bg-surface-1 p-5 sm:p-6',
        className,
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-bold text-text">{title}</h2>
          {subtitle ? <p className="text-xs text-muted">{subtitle}</p> : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-chip bg-accent" aria-hidden="true" />
            <span>{primaryLabel}</span>
          </span>
          {hasSecondary ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-chip bg-border-strong" aria-hidden="true" />
              <span>{secondaryLabel}</span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Area batang pill-bar berdampingan ala dasbor bersih */}
      <div
        role="img"
        aria-label={`${title}: total ${grandTotal}${valueSuffix ? ` ${valueSuffix}` : ''}`}
        className="flex items-stretch gap-3 pt-1"
      >
        {/* Skala sumbu Y ringkas */}
        <div
          aria-hidden="true"
          className="flex h-36 w-7 shrink-0 flex-col justify-between pb-6 text-right text-xs text-muted tabular-nums"
        >
          <span>{maxBar > 0 ? maxBar : ''}</span>
          <span>{yMid > 0 ? yMid : ''}</span>
          <span>0</span>
        </div>

        <div className="relative flex-1">
          {/* Garis bantu horizontal tipis */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1 bottom-6 flex flex-col justify-between"
          >
            <div className="border-t border-border opacity-50" />
            <div className="border-t border-border opacity-40" />
            <div className="border-t border-border" />
          </div>

          <div className="relative grid grid-cols-6 items-end gap-2 sm:gap-3">
            {data.map((item, idx) => {
              const pVal = Math.max(0, item.primary);
              const sVal = Math.max(0, item.secondary ?? 0);
              const total = pVal + sVal;
              const pHeight =
                maxBar > 0 && pVal > 0 ? Math.max(10, Math.round((pVal / maxBar) * 100)) : 0;
              const sHeight =
                maxBar > 0 && sVal > 0 ? Math.max(10, Math.round((sVal / maxBar) * 100)) : 0;

              return (
                <div key={item.key} className="flex flex-col items-center gap-2">
                  <div className="flex h-30 w-full flex-col items-center justify-end">
                    <span
                      className={cn(
                        'mb-1.5 text-xs font-bold tabular-nums',
                        pVal > 0 ? 'text-accent-text' : total > 0 ? 'text-text' : 'text-muted',
                      )}
                    >
                      {total}
                    </span>

                    <div className="flex items-end justify-center gap-1.5">
                      {pHeight > 0 ? (
                        <div
                          className="chart-bar-y w-2.5 rounded-chip bg-accent sm:w-3"
                          style={{ height: `${pHeight}px`, animationDelay: `${idx * 35}ms` }}
                        />
                      ) : (
                        <div className="h-1.5 w-2.5 rounded-chip bg-surface-3 sm:w-3" />
                      )}

                      {hasSecondary ? (
                        sHeight > 0 ? (
                          <div
                            className="chart-bar-y w-2.5 rounded-chip bg-border-strong sm:w-3"
                            style={{
                              height: `${sHeight}px`,
                              animationDelay: `${idx * 35 + 40}ms`,
                            }}
                          />
                        ) : (
                          <div className="h-1.5 w-2.5 rounded-chip bg-surface-2 sm:w-3" />
                        )
                      ) : null}
                    </div>
                  </div>

                  <span className="text-xs text-muted tabular-nums">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {grandTotal === 0 && emptyHint ? (
        <p className="border-t border-border pt-3 text-xs text-muted">{emptyHint}</p>
      ) : null}
    </section>
  );
}

export interface HorizontalBarItem {
  id: string;
  label: string;
  value: number;
  meta?: string;
  tone?: ChartTone;
}

export interface HorizontalBarChartProps {
  title: string;
  subtitle?: string;
  items: readonly HorizontalBarItem[];
  valueSuffix?: string;
  maxValue?: number;
  emptyMessage?: string;
  className?: string;
}

/**
 * Grafik batang horizontal untuk perbandingan antar departemen, tahap, atau kategori.
 */
export function HorizontalBarChart({
  title,
  subtitle,
  items,
  valueSuffix = '',
  maxValue,
  emptyMessage = 'Belum ada data untuk ditampilkan.',
  className,
}: HorizontalBarChartProps) {
  const computedMax = maxValue ?? Math.max(...items.map((i) => Math.max(0, i.value)), 0);

  return (
    <section
      aria-label={title}
      className={cn(
        'space-y-4 rounded-surface border border-border bg-surface-1 p-5',
        className,
      )}
    >
      <div className="space-y-0.5">
        <h2 className="font-display text-base font-bold text-text">{title}</h2>
        {subtitle ? <p className="text-xs text-muted">{subtitle}</p> : null}
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-muted">{emptyMessage}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item, idx) => {
            const val = Math.max(0, item.value);
            const pct = computedMax > 0 ? Math.min(100, Math.round((val / computedMax) * 100)) : 0;
            const barWidth = val > 0 ? Math.max(4, pct) : 0;
            const tone = item.tone ?? 'accent';

            return (
              <li key={item.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate font-bold text-text">{item.label}</span>
                    {item.meta ? (
                      <span className="shrink-0 text-muted">{item.meta}</span>
                    ) : null}
                  </div>
                  <span className={cn('shrink-0 font-bold tabular-nums', TONE_TEXT[tone])}>
                    {val}
                    {valueSuffix ? ` ${valueSuffix}` : ''}
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-chip bg-surface-2">
                  {barWidth > 0 ? (
                    <div
                      className={cn('chart-bar-x h-full rounded-chip', TONE_BG[tone])}
                      style={{ width: `${barWidth}%`, animationDelay: `${idx * 35}ms` }}
                    />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export interface ProportionSegment {
  id: string;
  label: string;
  value: number;
  tone: ChartTone;
}

export interface ProportionBarProps {
  title: string;
  subtitle?: string;
  segments: readonly ProportionSegment[];
  valueSuffix?: string;
  emptyMessage?: string;
  className?: string;
}

/**
 * Grafik proporsi tersegmentasi horizontal dengan legenda angka & persentase eksplisit.
 */
export function ProportionBar({
  title,
  subtitle,
  segments,
  valueSuffix = '',
  emptyMessage = 'Belum ada data tercatat.',
  className,
}: ProportionBarProps) {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);

  return (
    <section
      aria-label={title}
      className={cn(
        'space-y-4 rounded-surface border border-border bg-surface-1 p-5',
        className,
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-bold text-text">{title}</h2>
          {subtitle ? <p className="text-xs text-muted">{subtitle}</p> : null}
        </div>
        <span className="shrink-0 font-display text-sm font-extrabold text-text tabular-nums">
          {total}
          {valueSuffix ? ` ${valueSuffix}` : ''}
        </span>
      </div>

      <div
        role="img"
        aria-label={`${title}: total ${total}${valueSuffix ? ` ${valueSuffix}` : ''}`}
        className="flex h-3 w-full gap-0.5 overflow-hidden rounded-chip bg-surface-2"
      >
        {total > 0
          ? segments
              .filter((s) => s.value > 0)
              .map((s) => {
                const pct = Math.max(3, computeSharePercent(s.value, total));
                return (
                  <div
                    key={s.id}
                    className={cn('chart-bar-x h-full', TONE_BG[s.tone])}
                    style={{ width: `${pct}%` }}
                  />
                );
              })
          : null}
      </div>

      {total === 0 ? (
        <p className="text-xs text-muted">{emptyMessage}</p>
      ) : (
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {segments.map((s) => {
            const pct = computeSharePercent(s.value, total);
            return (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-control border border-border bg-bg px-3 py-2 text-xs"
              >
                <dt className="flex min-w-0 items-center gap-2 text-muted">
                  <span
                    className={cn('h-2.5 w-2.5 shrink-0 rounded-chip', TONE_BG[s.tone])}
                    aria-hidden="true"
                  />
                  <span className="truncate">{s.label}</span>
                </dt>
                <dd className="shrink-0 font-bold text-text tabular-nums">
                  {s.value} ({pct}%)
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </section>
  );
}

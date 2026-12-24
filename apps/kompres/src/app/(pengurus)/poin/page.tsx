import Link from 'next/link';
import {
  EmptyState,
  MonthlyTrendChart,
  PageHeader,
  Pagination,
  PointsLedgerRow,
  ProportionBar,
  formatSignedPoints,
  type PointSource,
} from '@/components/ui';
import {
  aggregateMonthlyPointsTrend,
  getCombinedPointsHistory,
  getCombinedPointsSummary,
} from '@/features/poin/queries';
import { POINT_SOURCES } from '@/features/poin/schema';
import { requirePermission } from '@/lib/auth/session';
import { cn } from '@/lib/cn';
import { formatWitaDate } from '@/lib/time';
import { paginateItems } from '@/lib/pagination';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Poin' };

interface SearchParams {
  sumber?: string;
  halaman?: string;
}

function buildPoinPageHref(filterSource: PointSource | undefined, nextPage: number): string {
  const sp = new URLSearchParams();
  if (filterSource) sp.set('sumber', filterSource);
  if (nextPage > 1) sp.set('halaman', String(nextPage));
  const qs = sp.toString();
  return qs ? `/poin?${qs}` : '/poin';
}

export default async function PoinPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission('kompres:self:read');
  const sp = await searchParams;

  const filterSource: PointSource | undefined = POINT_SOURCES.includes(
    sp.sumber as PointSource,
  )
    ? (sp.sumber as PointSource)
    : undefined;
  const page = Math.max(1, Number.parseInt(sp.halaman ?? '1', 10) || 1);

  const [summary, history] = await Promise.all([
    getCombinedPointsSummary(session.idPerisai),
    getCombinedPointsHistory(session.idPerisai, filterSource),
  ]);

  const pagedHistory = paginateItems(history, page, 10);

  const asOfEpoch =
    history[0]?.timestamp && history[0].timestamp > 0
      ? Math.max(history[0].timestamp, Math.floor(new Date().getTime() / 1000))
      : Math.floor(new Date().getTime() / 1000);
  const trendData = aggregateMonthlyPointsTrend(history, asOfEpoch).map((m) => ({
    key: m.key,
    label: m.label,
    primary: m.lomba,
    secondary: m.lainnya,
  }));

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Poin"
        description={
          summary.periodeNama
            ? `Ringkasan dan riwayat poin gabungan kegiatan, PDH, dan lomba pada periode ${summary.periodeNama}.`
            : 'Ringkasan dan riwayat poin gabungan kegiatan, PDH, dan lomba.'
        }
      />

      {/* Strip total & rincian per sumber */}
      <section
        aria-label="Rincian poin periode aktif"
        className="grid grid-cols-2 gap-4 rounded-surface border border-border bg-surface-1 p-5 lg:grid-cols-4"
      >
        <div className="space-y-1">
          <p className="text-xs text-muted">Total poin</p>
          <p className="font-display text-2xl font-extrabold text-accent-text tabular-nums sm:text-3xl">
            {summary.totalPoints}
          </p>
          <p className="text-xs text-muted tabular-nums">
            {summary.rank ? `Peringkat #${summary.rank} dari ${summary.totalRanked}` : 'Belum ada peringkat'}
          </p>
        </div>

        <div className="space-y-1 border-l border-border pl-4">
          <p className="text-xs text-muted">Dari lomba</p>
          <p className="font-display text-xl font-extrabold text-accent-text tabular-nums sm:text-2xl">
            {formatSignedPoints(summary.lombaPoints)}
          </p>
          <p className="text-xs text-muted">Lomba terverifikasi</p>
        </div>

        <div className="space-y-1 lg:border-l lg:border-border lg:pl-4">
          <p className="text-xs text-muted">Dari kegiatan</p>
          <p className="font-display text-xl font-extrabold text-text tabular-nums sm:text-2xl">
            {formatSignedPoints(summary.kegiatanPoints)}
          </p>
          <p className="text-xs text-muted">Absensi kegiatan</p>
        </div>

        <div className="space-y-1 border-l border-border pl-4">
          <p className="text-xs text-muted">Dari PDH</p>
          <p className="font-display text-xl font-extrabold text-text tabular-nums sm:text-2xl">
            {formatSignedPoints(summary.pdhPoints)}
          </p>
          <p className="text-xs text-muted">Catatan PDH</p>
        </div>
      </section>

      {/* Grafik perkembangan & komposisi poin */}
      <section
        aria-label="Visualisasi poin periode aktif"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <MonthlyTrendChart
          title="Tren poin 6 bulan terakhir"
          subtitle={
            filterSource
              ? `Menampilkan perolehan poin dari sumber ${filterSource}`
              : 'Perbandingan poin bulanan dari lomba dan kegiatan/PDH'
          }
          data={trendData}
          primaryLabel="Lomba"
          secondaryLabel="Kegiatan & PDH"
          valueSuffix="poin"
          emptyHint="Belum ada perolehan poin positif pada rentang 6 bulan terakhir."
        />

        <ProportionBar
          title="Komposisi sumber poin"
          subtitle="Proporsi seluruh sumber poin pada periode aktif"
          valueSuffix="poin"
          emptyMessage="Belum ada poin yang tercatat pada periode aktif."
          segments={[
            { id: 'lomba', label: 'Lomba', value: summary.lombaPoints, tone: 'accent' },
            { id: 'kegiatan', label: 'Kegiatan', value: summary.kegiatanPoints, tone: 'neutral' },
            { id: 'pdh', label: 'PDH', value: summary.pdhPoints, tone: 'muted' },
          ]}
        />
      </section>

      {/* Filter sumber (tab underline bersih) */}
      <nav
        aria-label="Filter sumber poin"
        className="flex flex-wrap gap-6 border-b border-border"
      >
        {([undefined, ...POINT_SOURCES] as const).map((src) => {
          const active = filterSource === src;
          const href = src ? `/poin?sumber=${src}` : '/poin';
          return (
            <Link
              key={src ?? 'semua'}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative inline-flex min-h-10 items-center pb-2.5 text-sm font-bold transition-colors duration-150',
                active ? 'text-accent-text' : 'text-muted hover:text-text',
              )}
            >
              <span>{src ?? 'Semua sumber'}</span>
              {active ? (
                <span
                  className="absolute right-0 bottom-0 left-0 h-0.5 rounded-t-chip bg-accent"
                  aria-hidden="true"
                />
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Buku besar poin gabungan */}
      {history.length === 0 ? (
        <EmptyState
          message={
            filterSource === 'Lomba'
              ? 'Belum ada poin lomba terverifikasi pada periode ini.'
              : 'Belum ada riwayat poin pada filter ini.'
          }
          actionLabel={filterSource === 'Lomba' ? 'Lapor lomba' : undefined}
          actionHref={filterSource === 'Lomba' ? '/lapor/baru' : undefined}
        />
      ) : (
        <section aria-label="Riwayat poin gabungan" className="space-y-4">
          <div className="rounded-surface border border-border bg-surface-1 px-5 py-2">
            {pagedHistory.items.map((entry) => (
              <PointsLedgerRow
                key={entry.id}
                source={entry.source}
                description={entry.description}
                detail={entry.detail}
                dateLabel={formatWitaDate(entry.timestamp)}
                points={entry.points}
              />
            ))}
          </div>

          <Pagination
            page={pagedHistory.page}
            totalPages={pagedHistory.totalPages}
            totalItems={pagedHistory.total}
            pageSize={10}
            itemLabel="mutasi poin"
            ariaLabel="Navigasi halaman riwayat poin"
            getPageHref={(p) => buildPoinPageHref(filterSource, p)}
          />
        </section>
      )}
    </main>
  );
}

import Link from 'next/link';
import { IconBell, IconMedal, IconPlus, IconTrophy } from '@/components/icons';
import {
  EmptyState,
  LombaRow,
  MonthlyTrendChart,
  PodiumStepper,
  ProportionBar,
  buttonVariants,
  resolvePodiumStages,
} from '@/components/ui';
import { getHomeDashboardData } from '@/features/poin/queries';
import { TreatmentAlertBanner } from '@/features/monev/components/treatment-alert-banner';
import { requirePermission } from '@/lib/auth/session';
import { formatDeadlineRemaining } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Beranda' };

function getFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first || fullName;
}

export default async function BerandaPage() {
  const session = await requirePermission('kompres:self:read');
  const data = await getHomeDashboardData(session.idPerisai);

  const firstName = getFirstName(session.namaLengkap);
  const {
    pointsSummary,
    featuredCompetition,
    upcomingOpportunities,
    unreadNotifications,
    treatmentBanner,
  } = data;

  let featuredCtaLabel = 'Lihat detail';
  let featuredSummary = '';
  if (featuredCompetition) {
    const resolved = resolvePodiumStages(featuredCompetition.stages);
    const submitStep = resolved[0];
    const finalisStep = resolved[1];
    const pemenangStep = resolved[2];

    if (pemenangStep && pemenangStep.status !== 'belum') {
      featuredSummary =
        pemenangStep.status === 'terverifikasi' && pemenangStep.detail
          ? `${pemenangStep.detail} terverifikasi`
          : `Pemenang ${pemenangStep.statusText.toLowerCase()}`;
      featuredCtaLabel =
        pemenangStep.status === 'ditolak' ? 'Perbaiki laporan' : 'Lihat detail lomba';
    } else if (finalisStep && finalisStep.status !== 'belum') {
      featuredSummary = `Finalis ${finalisStep.statusText.toLowerCase()}`;
      featuredCtaLabel =
        finalisStep.status === 'ditolak' ? 'Perbaiki laporan' : 'Laporkan hasil akhir';
    } else if (submitStep && submitStep.status !== 'belum') {
      featuredSummary = `Submit ${submitStep.statusText.toLowerCase()}`;
      featuredCtaLabel =
        submitStep.status === 'ditolak' ? 'Perbaiki laporan' : 'Laporkan lolos finalis';
    }
  }

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-7">
      {/* Header sapaan + periode */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-extrabold text-text sm:text-2xl">
            Halo, {firstName}
          </h1>
          <p className="text-sm text-muted">
            {pointsSummary.periodeNama
              ? `Periode ${pointsSummary.periodeNama}`
              : 'Portal Kompetisi dan Prestasi'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadNotifications > 0 ? (
            <Link
              href="/notifikasi"
              className={buttonVariants({ variant: 'secondary', size: 'md' })}
            >
              <IconBell size={16} />
              <span className="tabular-nums">{unreadNotifications} belum dibaca</span>
            </Link>
          ) : null}
          {featuredCompetition ? (
            <Link
              href="/lapor/baru"
              className={buttonVariants({ variant: 'primary', size: 'md' })}
            >
              <IconPlus size={16} />
              <span>Lapor lomba</span>
            </Link>
          ) : null}
        </div>
      </header>

      {treatmentBanner ? <TreatmentAlertBanner treatment={treatmentBanner} /> : null}

      {/* Pintasan cepat HP untuk fitur Fase 2 di luar bottom bar 4-item */}
      <nav aria-label="Pintasan pengurus" className="flex flex-wrap gap-2 lg:hidden">
        <Link href="/monev" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
          Monev
        </Link>
        <Link href="/mentoring" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
          Mentoring
        </Link>
      </nav>

      {/* Baris atas asimetris: Lomba aktif (kiri) + Ringkasan Poin & Peringkat (kanan) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section aria-label="Lomba terbaru Anda" className="lg:col-span-7">
          {featuredCompetition ? (
            <div className="flex h-full flex-col justify-between space-y-5 rounded-surface border border-border bg-surface-1 p-5 sm:p-6">
              <PodiumStepper stages={featuredCompetition.stages} animate />

              <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-lg font-extrabold text-text sm:text-xl">
                    {featuredCompetition.judul_kompetisi}
                  </h2>
                  <p className="text-sm text-muted">
                    {featuredSummary} ({featuredCompetition.tingkat},{' '}
                    {featuredCompetition.kategoriLabel})
                  </p>
                </div>

                <Link
                  href={`/lomba-saya/${featuredCompetition.id_partisipasi}`}
                  className={buttonVariants({ variant: 'primary', size: 'md' })}
                >
                  {featuredCtaLabel}
                </Link>
              </div>
            </div>
          ) : (
            <EmptyState
              className="h-full justify-center"
              message="Belum ada lomba yang kamu laporkan. Laporkan lomba pertamamu."
              actionLabel="Lapor lomba"
              actionHref="/lapor/baru"
            />
          )}
        </section>

        {/* Ringkasan Poin & Peringkat dalam panel bersih */}
        <section
          aria-label="Ringkasan poin dan peringkat"
          className="grid grid-cols-2 gap-4 lg:col-span-5 lg:grid-cols-1"
        >
          <Link
            href="/poin"
            className="group flex flex-col items-start gap-2.5 rounded-surface border border-border bg-surface-1 p-4 transition-colors duration-150 hover:border-border-strong sm:flex-row sm:items-center sm:gap-3.5 sm:p-5"
          >
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-chip border border-accent-border bg-accent-subtle text-accent-text sm:h-11 sm:w-11"
            >
              <IconMedal size={19} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs text-muted">Total poin periode ini</p>
              <p className="font-display text-2xl font-extrabold text-accent-text tabular-nums group-hover:underline sm:text-3xl">
                {pointsSummary.totalPoints}
              </p>
              <p className="text-xs text-muted tabular-nums">
                Termasuk +{pointsSummary.lombaPoints} dari lomba
                {pointsSummary.sanksiPoints < 0 ? ` (${pointsSummary.sanksiPoints} sanksi)` : ''}
              </p>
            </div>
          </Link>

          <div className="flex flex-col items-start gap-2.5 rounded-surface border border-border bg-surface-1 p-4 sm:flex-row sm:items-center sm:gap-3.5 sm:p-5">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-chip border border-border bg-surface-2 text-muted sm:h-11 sm:w-11"
            >
              <IconTrophy size={19} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs text-muted">Peringkat sementara</p>
              <p className="font-display text-2xl font-extrabold text-text tabular-nums sm:text-3xl">
                {pointsSummary.rank ? `#${pointsSummary.rank}` : '-'}
              </p>
              <p className="text-xs text-muted tabular-nums">
                Dari {pointsSummary.totalRanked} pengurus aktif
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Grafik perkembangan & komposisi poin */}
      <section
        aria-label="Grafik perkembangan poin"
        className="grid grid-cols-1 gap-5 lg:grid-cols-2"
      >
        <MonthlyTrendChart
          title="Perkembangan poin 6 bulan terakhir"
          subtitle="Akumulasi poin bulanan pada periode aktif"
          data={data.monthlyPointsTrend}
          primaryLabel="Lomba"
          secondaryLabel="Kegiatan & PDH"
          valueSuffix="poin"
          emptyHint="Belum ada perolehan poin tercatat dalam 6 bulan terakhir."
        />

        <ProportionBar
          title="Komposisi sumber poin"
          subtitle="Kontribusi poin dari lomba, kegiatan, dan PDH"
          valueSuffix="poin"
          emptyMessage="Belum ada poin yang terkumpul pada periode ini."
          segments={[
            { id: 'lomba', label: 'Lomba', value: pointsSummary.lombaPoints, tone: 'accent' },
            {
              id: 'kegiatan',
              label: 'Kegiatan',
              value: pointsSummary.kegiatanPoints,
              tone: 'neutral',
            },
            { id: 'pdh', label: 'PDH', value: pointsSummary.pdhPoints, tone: 'muted' },
          ]}
        />
      </section>

      {/* Peluang segera tutup */}
      <section aria-label="Peluang segera tutup" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-text">Segera tutup</h2>
          <Link href="/peluang" className="text-sm font-bold text-accent-text hover:underline">
            Lihat semua
          </Link>
        </div>

        {upcomingOpportunities.length === 0 ? (
          <EmptyState message="Belum ada peluang yang dibuka." />
        ) : (
          <div className="border-t border-border">
            {upcomingOpportunities.map((opp) => {
              const deadline = formatDeadlineRemaining(opp.deadline_pendaftaran, data.asOfEpoch);
              return (
                <LombaRow
                  key={opp.id_kompetisi}
                  href={`/peluang/${opp.slug}`}
                  title={opp.nama_kompetisi}
                  organizer={opp.penyelenggara}
                  level={opp.tingkat}
                  category={opp.kategori}
                  timeRemainingText={deadline.text}
                  isUrgent={deadline.isUrgent}
                  isClosed={!deadline.isOpen}
                />
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

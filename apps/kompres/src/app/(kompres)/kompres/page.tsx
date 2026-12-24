import Link from 'next/link';
import { hasPermission } from '@perisai/permissions';
import { IconPlus, IconQueue } from '@/components/icons';
import {
  AccessDenied,
  EmptyState,
  HorizontalBarChart,
  LombaRow,
  MonthlyTrendChart,
  PageHeader,
  ProportionBar,
  buttonVariants,
} from '@/components/ui';
import { STAGE_SHORT_LABELS } from '@/features/partisipasi/schema';
import { getKompresDashboardStats } from '@/features/verifikasi/queries';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';
import { formatDeadlineRemaining } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dasbor Kompres' };

export default async function KompresDashboardPage() {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:read_all')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Dasbor Kompres hanya tersedia untuk pengurus Departemen Kompetisi dan Prestasi."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const stats = await getKompresDashboardStats(session.idPerisai);

  return (
    <main className="space-y-8 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Dasbor Kompres"
        description="Ringkasan antrean verifikasi, partisipasi bulan ini, dan peluang yang segera ditutup."
        action={
          <>
            <Link
              href="/kompres/verifikasi"
              className={buttonVariants({ variant: 'primary', size: 'md' })}
            >
              <IconQueue size={16} />
              <span>Buka antrean</span>
            </Link>
            <Link
              href="/kompres/peluang/baru"
              className={buttonVariants({ variant: 'secondary', size: 'md' })}
            >
              <IconPlus size={16} />
              <span>Tambah peluang</span>
            </Link>
          </>
        }
      />

      {/* Strip angka metrik datar dalam panel permukaan bersih */}
      <section
        aria-label="Ringkasan angka Kompres"
        className="grid grid-cols-1 gap-4 rounded-surface border border-border bg-surface-1 p-5 sm:grid-cols-3"
      >
        <div className="space-y-1">
          <p className="text-xs text-muted">Menunggu verifikasi</p>
          <p
            className={
              stats.pendingCount > 0
                ? 'font-display text-2xl font-extrabold text-accent-text tabular-nums sm:text-3xl'
                : 'font-display text-2xl font-extrabold text-text tabular-nums sm:text-3xl'
            }
          >
            {stats.pendingCount}
          </p>
        </div>

        <div className="space-y-1 sm:border-l sm:border-border sm:pl-6">
          <p className="text-xs text-muted">Lomba dilaporkan bulan ini</p>
          <p className="font-display text-2xl font-extrabold text-text tabular-nums sm:text-3xl">
            {stats.monthlyParticipations}
          </p>
        </div>

        <div className="space-y-1 sm:border-l sm:border-border sm:pl-6">
          <p className="text-xs text-muted">Peluang tutup 7 hari ke depan</p>
          <p className="font-display text-2xl font-extrabold text-text tabular-nums sm:text-3xl">
            {stats.closingSoonCount}
          </p>
        </div>
      </section>

      {/* Pintasan cepat ruang Kompres (memudahkan akses menu di HP) */}
      <nav aria-label="Pintasan kelola Kompres" className="flex flex-wrap gap-2 lg:hidden">
        <Link
          href="/kompres/monev"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          Kelola monev
        </Link>
        <Link
          href="/kompres/monev/rapor-merah"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          Rapor Merah
        </Link>
        <Link
          href="/kompres/pj-departemen"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          PJ departemen
        </Link>
        <Link
          href="/kompres/mentoring"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          Mentoring
        </Link>
        <Link
          href="/kompres/kategori"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          Kategori lomba
        </Link>
        <Link
          href="/kompres/capaian"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          Katalog capaian
        </Link>
        <Link
          href="/kompres/notifikasi"
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          Notifikasi keluar
        </Link>
      </nav>

      {/* Grafik perkembangan & distribusi laporan */}
      <section aria-label="Grafik ringkasan Kompres" className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <MonthlyTrendChart
            title="Tren laporan tahap 6 bulan terakhir"
            subtitle="Jumlah laporan tahap yang masuk dan terverifikasi per bulan"
            data={stats.monthlyReportTrend}
            primaryLabel="Terverifikasi"
            secondaryLabel="Menunggu / ditolak"
            valueSuffix="tahap"
            emptyHint="Belum ada laporan tahap dalam 6 bulan terakhir."
          />

          <HorizontalBarChart
            title="Partisipasi lomba per departemen"
            subtitle="Sebaran jumlah lomba yang dilaporkan oleh tiap departemen"
            valueSuffix="lomba"
            items={stats.departmentStats.map((d, idx) => ({
              id: d.id,
              label: d.fullName,
              value: d.value,
              tone: idx === 0 && d.value > 0 ? 'accent' : 'neutral',
            }))}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ProportionBar
            title="Status verifikasi tahap"
            subtitle="Proporsi seluruh tahap laporan yang masuk ke Kompres"
            valueSuffix="tahap"
            emptyMessage="Belum ada tahap laporan yang masuk."
            segments={[
              {
                id: 'terverifikasi',
                label: 'Terverifikasi',
                value: stats.statusTotals.terverifikasi,
                tone: 'accent',
              },
              {
                id: 'menunggu',
                label: 'Menunggu',
                value: stats.statusTotals.menunggu,
                tone: 'neutral',
              },
              {
                id: 'ditolak',
                label: 'Ditolak',
                value: stats.statusTotals.ditolak,
                tone: 'danger',
              },
            ]}
          />

          <HorizontalBarChart
            title="Tahap capaian terverifikasi"
            subtitle="Perjalanan capaian pengurus dari Submit hingga Pemenang"
            valueSuffix="tahap"
            items={[
              {
                id: 'submit',
                label: 'Submit / Ikut Serta',
                value: stats.verifiedStageTotals.submit,
                tone: 'neutral',
              },
              {
                id: 'finalis',
                label: 'Finalis',
                value: stats.verifiedStageTotals.finalis,
                tone: 'neutral',
              },
              {
                id: 'pemenang',
                label: 'Pemenang',
                value: stats.verifiedStageTotals.pemenang,
                tone: 'accent',
              },
            ]}
          />
        </div>
      </section>

      {/* Antrean tertua */}
      <section aria-label="Antrean verifikasi tertua" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-text">Menunggu verifikasi terlama</h2>
          <Link
            href="/kompres/verifikasi"
            className="text-sm font-bold text-accent-text hover:underline"
          >
            Lihat semua
          </Link>
        </div>

        {stats.oldestPending.length === 0 ? (
          <EmptyState message="Tidak ada laporan yang menunggu verifikasi." />
        ) : (
          <div className="border-t border-border">
            {stats.oldestPending.map((row) => (
              <LombaRow
                key={row.id_tahap}
                href={`/kompres/verifikasi/${row.id_tahap}`}
                title={row.judul_kompetisi}
                organizer={`${row.pelaporNama} (${row.departemenNama})`}
                level={row.tingkat}
                category={row.kategoriLabel}
                stageLabel={STAGE_SHORT_LABELS[row.tahap]}
                status={row.status_verifikasi}
              />
            ))}
          </div>
        )}
      </section>

      {/* Peluang segera tutup */}
      <section aria-label="Peluang segera tutup" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-text">Peluang segera tutup</h2>
          <Link href="/kompres/peluang" className="text-sm font-bold text-accent-text hover:underline">
            Kelola peluang
          </Link>
        </div>

        {stats.closingSoon.length === 0 ? (
          <EmptyState message="Tidak ada peluang yang menutup pendaftaran dalam 7 hari ke depan." />
        ) : (
          <div className="border-t border-border">
            {stats.closingSoon.map((opp) => {
              const deadline = formatDeadlineRemaining(opp.deadline_pendaftaran, stats.asOfEpoch);
              return (
                <LombaRow
                  key={opp.id_kompetisi}
                  href={`/kompres/peluang/${opp.id_kompetisi}`}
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

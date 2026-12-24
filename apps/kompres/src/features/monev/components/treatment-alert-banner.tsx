import Link from 'next/link';
import { IconAlertTriangle, IconClock, IconPlus, IconShieldAlert } from '@/components/icons';
import { buttonVariants } from '@/components/ui';
import type { ActiveTreatmentBannerData } from '@/features/monev/queries';
import { formatWitaDate } from '@/lib/time';

interface TreatmentAlertBannerProps {
  treatment: ActiveTreatmentBannerData;
  showMonevLink?: boolean;
}

/**
 * Spanduk peringatan di Beranda dan halaman Monev saat pengurus masuk masa Treatment H+14
 * atau sudah dikenakan sanksi otomatis -25 poin.
 * Memakai token warna danger/border tanpa emoji atau gradient.
 */
export function TreatmentAlertBanner({
  treatment,
  showMonevLink = true,
}: TreatmentAlertBannerProps) {
  const tenggatText = formatWitaDate(treatment.tenggat_treatment);

  if (treatment.hasil === 'gagal_treatment') {
    return (
      <section
        role="alert"
        aria-label="Status sanksi Treatment H+14"
        className="rounded-surface border border-danger bg-surface-1 p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-chip border border-danger bg-surface-2 text-danger"
            >
              <IconShieldAlert size={18} />
            </span>
            <div className="space-y-1">
              <p className="font-display text-base font-extrabold text-danger">
                Sanksi Treatment H+14 diterapkan ({treatment.poin_sanksi} poin)
              </p>
              <p className="text-sm text-text">
                Masa Treatment untuk {treatment.judul_sesi} berakhir pada {tenggatText} tanpa
                laporan lomba baru. Pemotongan {treatment.poin_sanksi} poin tercatat otomatis di
                rekap poin periode ini.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link href="/lapor/baru" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
              <IconPlus size={15} />
              <span>Lapor lomba</span>
            </Link>
            {showMonevLink ? (
              <Link href="/monev" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                Detail monev
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      role="alert"
      aria-label="Peringatan masa Treatment H+14"
      className="rounded-surface border border-danger bg-surface-1 p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-chip border border-danger bg-surface-2 text-danger"
          >
            <IconAlertTriangle size={18} />
          </span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-base font-extrabold text-danger">
                Anda masuk masa Treatment H+14 (Rapor Merah)
              </p>
              <span className="inline-flex items-center gap-1 rounded-chip border border-danger bg-surface-2 px-2.5 py-0.5 text-xs font-bold text-danger tabular-nums">
                <IconClock size={13} />
                <span>Sisa {treatment.sisa_hari} hari</span>
              </span>
            </div>
            <p className="text-sm text-text">
              Status {treatment.judul_sesi}: tercatat {treatment.jumlah_lomba_terakhir} lomba
              (indikator Merah: 0–1 lomba). Laporkan lomba baru sebelum{' '}
              <span className="font-bold">{tenggatText}</span> agar lulus Treatment. Jika melewati
              tenggat tanpa pembaruan di web, sistem memotong otomatis{' '}
              <span className="font-bold text-danger">-25 poin</span>.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link href="/lapor/baru" className={buttonVariants({ variant: 'primary', size: 'md' })}>
            <IconPlus size={16} />
            <span>Lapor lomba sekarang</span>
          </Link>
          {showMonevLink ? (
            <Link href="/monev" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
              Lihat monev
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}

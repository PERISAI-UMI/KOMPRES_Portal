import Link from 'next/link';
import { notFound } from 'next/navigation';
import { IconCalendar, IconExternalLink } from '@/components/icons';
import { PageHeader, buttonVariants } from '@/components/ui';
import { CopyWhatsAppButton } from '@/features/kompetisi/components/copy-wa-button';
import { getPublishedOpportunityBySlug } from '@/features/kompetisi/queries';
import {
  OPPORTUNITY_TYPE_LABELS,
  PARTICIPANT_TYPE_LABELS,
  formatOpportunityWhatsAppText,
  type ParticipantType,
} from '@/features/kompetisi/schema';
import { requirePermission } from '@/lib/auth/session';
import { formatDeadlineRemaining, formatWitaDate } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Detail peluang' };

export default async function DetailPeluangPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await requirePermission('opportunities:read');
  const { slug } = await params;

  const opp = await getPublishedOpportunityBySlug(slug);
  if (!opp) notFound();

  const deadline = formatDeadlineRemaining(opp.deadline_pendaftaran);
  const appOrigin = (process.env.APP_ORIGIN?.trim() || '').replace(/\/+$/, '');
  const waText = formatOpportunityWhatsAppText({
    nama_kompetisi: opp.nama_kompetisi,
    penyelenggara: opp.penyelenggara,
    tingkat: opp.tingkat,
    kategori: opp.kategoriLabel,
    jenis_peserta: opp.jenis_peserta,
    deadline_pendaftaran: opp.deadline_pendaftaran,
    link_pendaftaran: opp.link_pendaftaran,
    link_panduan: opp.link_panduan,
    portalDetailUrl: appOrigin ? `${appOrigin}/peluang/${opp.slug}` : null,
  });

  const pesertaLabel =
    opp.jenis_peserta && opp.jenis_peserta in PARTICIPANT_TYPE_LABELS
      ? PARTICIPANT_TYPE_LABELS[opp.jenis_peserta as ParticipantType]
      : 'Belum ditentukan';

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title={opp.nama_kompetisi}
        description={opp.penyelenggara}
        backHref="/peluang"
        backLabel="Daftar peluang"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <CopyWhatsAppButton text={waText} size="lg" />
            <Link
              href={`/lapor/baru?kompetisi=${encodeURIComponent(opp.slug)}`}
              className={buttonVariants({ variant: 'primary', size: 'lg' })}
            >
              Lapor ikut serta
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {opp.link_poster ? (
            <div className="overflow-hidden rounded-surface border border-border bg-surface-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={opp.link_poster}
                alt={`Poster ${opp.nama_kompetisi}`}
                className="max-h-[480px] w-full object-contain bg-bg"
              />
            </div>
          ) : null}

          <section
            aria-label="Deskripsi peluang"
            className="space-y-3 rounded-surface border border-border bg-surface-1 p-5"
          >
            <h2 className="font-display text-lg font-bold text-text">Deskripsi</h2>
            <p className="max-w-[65ch] whitespace-pre-line text-base text-text">
              {opp.deskripsi || 'Belum ada deskripsi tambahan.'}
            </p>
          </section>
        </div>

        <aside className="space-y-4">
          <section
            aria-label="Ringkasan informasi"
            className="space-y-4 rounded-surface border border-border bg-surface-1 p-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <span className="text-xs text-muted">Status pendaftaran</span>
              <span
                className={
                  !deadline.isOpen
                    ? 'text-sm font-bold text-muted'
                    : deadline.isUrgent
                      ? 'text-sm font-bold text-accent-text'
                      : 'text-sm font-bold text-text'
                }
              >
                {deadline.text}
              </span>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Tipe</dt>
                <dd className="font-bold text-text">
                  {OPPORTUNITY_TYPE_LABELS[opp.tipe] ?? opp.tipe}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Kategori</dt>
                <dd className="font-bold text-text">{opp.kategoriLabel}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Tingkat</dt>
                <dd className="font-bold text-text">{opp.tingkat}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Peserta</dt>
                <dd className="font-bold text-text">{pesertaLabel}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-muted">
                  <IconCalendar size={16} />
                  <span>Batas daftar</span>
                </dt>
                <dd className="font-bold text-text tabular-nums">
                  {opp.deadline_pendaftaran
                    ? `${formatWitaDate(opp.deadline_pendaftaran)} WITA`
                    : 'Belum ditentukan'}
                </dd>
              </div>
              {opp.tanggal_pelaksanaan ? (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted">Pelaksanaan</dt>
                  <dd className="text-right font-bold text-text">{opp.tanggal_pelaksanaan}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {opp.link_pendaftaran || opp.link_panduan ? (
            <section
              aria-label="Tautan eksternal"
              className="space-y-2 rounded-surface border border-border bg-surface-1 p-5"
            >
              <h2 className="font-display text-base font-bold text-text">Tautan resmi</h2>
              <div className="flex flex-col gap-2 pt-1">
                {opp.link_pendaftaran ? (
                  <a
                    href={opp.link_pendaftaran}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: 'secondary', size: 'lg', fullWidth: true })}
                  >
                    <IconExternalLink size={18} />
                    <span>Buka tautan pendaftaran</span>
                  </a>
                ) : null}
                {opp.link_panduan ? (
                  <a
                    href={opp.link_panduan}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: 'secondary', size: 'lg', fullWidth: true })}
                  >
                    <IconExternalLink size={18} />
                    <span>Buka buku panduan</span>
                  </a>
                ) : null}
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </main>
  );
}

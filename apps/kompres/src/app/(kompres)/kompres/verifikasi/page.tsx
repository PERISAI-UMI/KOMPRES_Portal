import Link from 'next/link';
import { hasPermission } from '@perisai/permissions';
import {
  AccessDenied,
  Button,
  EmptyState,
  PageHeader,
  Select,
  buttonVariants,
  type VerificationStatus,
} from '@/components/ui';
import {
  PARTICIPATION_STAGES,
  STAGE_SHORT_LABELS,
  type ParticipationStage,
} from '@/features/partisipasi/schema';
import { VerificationQueueTable } from '@/features/verifikasi/components/verification-queue-table';
import { listVerificationQueue } from '@/features/verifikasi/queries';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Antrean verifikasi' };

interface SearchParams {
  status?: string;
  tahap?: string;
  departemen?: string;
}

export default async function AntreanVerifikasiPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:verify')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Antrean verifikasi hanya tersedia untuk pengurus Departemen Kompetisi dan Prestasi."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const sp = await searchParams;
  const status: VerificationStatus =
    sp.status === 'terverifikasi' || sp.status === 'ditolak' ? sp.status : 'menunggu';
  const tahap = (PARTICIPATION_STAGES as readonly string[]).includes(sp.tahap ?? '')
    ? (sp.tahap as ParticipationStage)
    : undefined;
  const idDepartemen = sp.departemen
    ? Number.parseInt(sp.departemen, 10) || undefined
    : undefined;

  const { departments, items, pendingTotal } = await listVerificationQueue({
    verifierPrn: session.idPerisai,
    status,
    tahap,
    idDepartemen,
  });

  const hasFilter = status !== 'menunggu' || Boolean(tahap) || Boolean(idDepartemen);

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Antrean verifikasi"
        description={`Urut dari laporan tertua. Saat ini ada ${pendingTotal} tahap menunggu verifikasi.`}
      />

      <form
        method="GET"
        action="/kompres/verifikasi"
        className="space-y-3 rounded-surface border border-border bg-surface-1 p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="verif-status" className="sr-only">
              Filter status verifikasi
            </label>
            <Select id="verif-status" name="status" defaultValue={status}>
              <option value="menunggu">Menunggu verifikasi</option>
              <option value="terverifikasi">Terverifikasi</option>
              <option value="ditolak">Ditolak</option>
            </Select>
          </div>

          <div>
            <label htmlFor="verif-tahap" className="sr-only">
              Filter tahap lomba
            </label>
            <Select id="verif-tahap" name="tahap" defaultValue={tahap ?? ''}>
              <option value="">Semua tahap</option>
              {PARTICIPATION_STAGES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_SHORT_LABELS[s]}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="verif-dept" className="sr-only">
              Filter departemen
            </label>
            <Select
              id="verif-dept"
              name="departemen"
              defaultValue={idDepartemen ? String(idDepartemen) : ''}
            >
              <option value="">Semua departemen</option>
              {departments.map((d) => (
                <option key={d.id_departemen} value={String(d.id_departemen)}>
                  {d.nama_departemen}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" size="md">
            Terapkan filter
          </Button>
          {hasFilter ? (
            <Link
              href="/kompres/verifikasi"
              className={buttonVariants({ variant: 'ghost', size: 'md' })}
            >
              Atur ulang
            </Link>
          ) : null}
        </div>
      </form>

      {items.length === 0 ? (
        <EmptyState
          message={
            status === 'menunggu'
              ? 'Tidak ada laporan yang menunggu verifikasi.'
              : 'Tidak ada laporan pada filter status ini.'
          }
        />
      ) : (
        <VerificationQueueTable items={items} />
      )}
    </main>
  );
}

import Link from 'next/link';
import { hasPermission } from '@perisai/permissions';
import { IconAlertTriangle, IconPencil, IconPlus, IconSearch } from '@/components/icons';
import {
  AccessDenied,
  Button,
  EmptyState,
  Input,
  PageHeader,
  Select,
  buttonVariants,
} from '@/components/ui';
import { CopyWhatsAppButton } from '@/features/kompetisi/components/copy-wa-button';
import { listAdminOpportunities } from '@/features/kompetisi/queries';
import {
  OPPORTUNITY_STATUSES,
  OPPORTUNITY_STATUS_LABELS,
  formatOpportunityWhatsAppText,
  type OpportunityStatus,
} from '@/features/kompetisi/schema';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';
import { formatDeadlineRemaining } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kelola peluang' };

interface SearchParams {
  q?: string;
  status?: string;
  lengkapi?: string;
  halaman?: string;
}

function buildAdminPageHref(sp: SearchParams, nextPage: number): string {
  const params = new URLSearchParams();
  if (sp.q) params.set('q', sp.q);
  if (sp.status && sp.status !== 'semua') params.set('status', sp.status);
  if (sp.lengkapi === '1') params.set('lengkapi', '1');
  if (nextPage > 1) params.set('halaman', String(nextPage));
  const qs = params.toString();
  return qs ? `/kompres/peluang?${qs}` : '/kompres/peluang';
}

export default async function KompresPeluangPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'opportunities:read')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Pengelolaan peluang hanya tersedia untuk pengurus Departemen Kompetisi dan Prestasi."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const sp = await searchParams;
  const search = sp.q?.trim() ?? '';
  const status = sp.status?.trim() || 'semua';
  const perluDilengkapi = sp.lengkapi === '1';
  const page = Math.max(1, Number.parseInt(sp.halaman ?? '1', 10) || 1);

  const canCreate = hasPermission(session.permissions, 'opportunities:create');
  const canUpdate = hasPermission(session.permissions, 'opportunities:update');

  const result = await listAdminOpportunities({
    search,
    status,
    perluDilengkapi,
    page,
  });

  const nowEpoch = result.asOfEpoch;
  const appOrigin = (process.env.APP_ORIGIN?.trim() || '').replace(/\/+$/, '');

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Kelola peluang"
        description="Peluang yang diterbitkan otomatis tampil di Portal Kompres dan web Sistem Informasi."
        action={
          canCreate ? (
            <Link
              href="/kompres/peluang/baru"
              className={buttonVariants({ variant: 'primary', size: 'md' })}
            >
              <IconPlus size={16} />
              <span>Tambah peluang</span>
            </Link>
          ) : undefined
        }
      />

      <form
        method="GET"
        action="/kompres/peluang"
        className="space-y-3 rounded-surface border border-border bg-surface-1 p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <label htmlFor="admin-peluang-q" className="sr-only">
              Cari peluang
            </label>
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
              <IconSearch size={18} />
            </span>
            <Input
              id="admin-peluang-q"
              name="q"
              type="search"
              defaultValue={search}
              placeholder="Cari nama lomba atau penyelenggara"
              className="pl-10"
            />
          </div>

          <div>
            <label htmlFor="admin-peluang-status" className="sr-only">
              Filter status publikasi
            </label>
            <Select id="admin-peluang-status" name="status" defaultValue={status}>
              <option value="semua">Semua status publikasi</option>
              {OPPORTUNITY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {OPPORTUNITY_STATUS_LABELS[st]}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-3">
            <input
              id="admin-peluang-lengkapi"
              name="lengkapi"
              type="checkbox"
              value="1"
              defaultChecked={perluDilengkapi}
              className="h-5 w-5 accent-accent"
            />
            <label htmlFor="admin-peluang-lengkapi" className="cursor-pointer text-sm text-text">
              Perlu dilengkapi kategori
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" size="md">
            Terapkan filter
          </Button>
          {search || status !== 'semua' || perluDilengkapi ? (
            <Link
              href="/kompres/peluang"
              className={buttonVariants({ variant: 'ghost', size: 'md' })}
            >
              Atur ulang
            </Link>
          ) : null}
        </div>
      </form>

      {result.items.length === 0 ? (
        <EmptyState message="Belum ada peluang yang sesuai filter." />
      ) : (
        <section aria-label="Daftar peluang kelolaan" className="space-y-4">
          <p className="text-xs text-muted tabular-nums">
            Menampilkan {result.items.length} dari {result.total} peluang
          </p>

          <ul className="divide-y divide-border border-y border-border">
            {result.items.map((item) => {
              const deadline = formatDeadlineRemaining(item.deadline_pendaftaran, nowEpoch);
              const needsCategory = item.id_kategori === null;
              const statusLabel =
                OPPORTUNITY_STATUS_LABELS[item.status as OpportunityStatus] ?? item.status;
              const waText = formatOpportunityWhatsAppText({
                nama_kompetisi: item.nama_kompetisi,
                penyelenggara: item.penyelenggara,
                tingkat: item.tingkat,
                kategori: item.kategori,
                jenis_peserta: item.jenis_peserta,
                deadline_pendaftaran: item.deadline_pendaftaran,
                link_pendaftaran: item.link_pendaftaran,
                link_panduan: item.link_panduan,
                portalDetailUrl: appOrigin ? `${appOrigin}/peluang/${item.slug}` : null,
              });

              return (
                <li
                  key={item.id_kompetisi}
                  className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-chip border border-border bg-surface-2 px-2 py-0.5 text-xs font-bold text-text">
                        {statusLabel}
                      </span>
                      <span className="rounded-chip border border-border bg-surface-2 px-2 py-0.5 text-xs text-muted">
                        {item.tingkat}
                      </span>
                      <span className="text-xs text-muted">{item.kategori}</span>
                      {needsCategory ? (
                        <span className="inline-flex items-center gap-1 rounded-chip border border-accent-border bg-accent-subtle px-2 py-0.5 text-xs font-bold text-accent-text">
                          <IconAlertTriangle size={12} />
                          <span>Perlu dilengkapi</span>
                        </span>
                      ) : null}
                    </div>

                    <p className="font-display text-base font-bold text-text">
                      {item.nama_kompetisi}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span>{item.penyelenggara}</span>
                      <span
                        className={
                          !deadline.isOpen
                            ? 'text-muted'
                            : deadline.isUrgent
                              ? 'font-bold text-accent-text'
                              : 'text-text'
                        }
                      >
                        {deadline.text}
                      </span>
                      <span className="tabular-nums">{item.participationCount} laporan</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <CopyWhatsAppButton text={waText} size="md" />
                    {canUpdate ? (
                      <Link
                        href={`/kompres/peluang/${item.id_kompetisi}`}
                        className={buttonVariants({ variant: 'secondary', size: 'md' })}
                      >
                        <IconPencil size={16} />
                        <span>Ubah</span>
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {result.totalPages > 1 ? (
            <nav
              aria-label="Navigasi halaman kelola peluang"
              className="flex items-center justify-between gap-3 pt-2"
            >
              {result.page > 1 ? (
                <Link
                  href={buildAdminPageHref(sp, result.page - 1)}
                  className={buttonVariants({ variant: 'secondary', size: 'md' })}
                >
                  Sebelumnya
                </Link>
              ) : (
                <span />
              )}

              <p className="text-xs text-muted tabular-nums">
                Halaman {result.page} dari {result.totalPages}
              </p>

              {result.page < result.totalPages ? (
                <Link
                  href={buildAdminPageHref(sp, result.page + 1)}
                  className={buttonVariants({ variant: 'secondary', size: 'md' })}
                >
                  Berikutnya
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </section>
      )}
    </main>
  );
}

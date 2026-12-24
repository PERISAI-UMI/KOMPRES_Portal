import Link from 'next/link';
import {
  EmptyState,
  LombaRow,
  PageHeader,
  buttonVariants,
} from '@/components/ui';
import { OpportunityFilters } from '@/features/kompetisi/components/opportunity-filters';
import {
  listActiveCategories,
  listPublishedOpportunities,
} from '@/features/kompetisi/queries';
import { requirePermission } from '@/lib/auth/session';
import { formatDeadlineRemaining } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Peluang' };

interface SearchParams {
  q?: string;
  kategori?: string;
  tingkat?: string;
  buka?: string;
  halaman?: string;
}

function buildPageHref(params: SearchParams, nextPage: number): string {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.kategori) sp.set('kategori', params.kategori);
  if (params.tingkat) sp.set('tingkat', params.tingkat);
  if (params.buka && params.buka !== 'buka') sp.set('buka', params.buka);
  if (nextPage > 1) sp.set('halaman', String(nextPage));
  const qs = sp.toString();
  return qs ? `/peluang?${qs}` : '/peluang';
}

export default async function PeluangPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission('opportunities:read');
  const sp = await searchParams;

  const search = sp.q?.trim() ?? '';
  const idKategori = sp.kategori ? Number.parseInt(sp.kategori, 10) || undefined : undefined;
  const tingkat = sp.tingkat?.trim() || undefined;
  const statusBuka: 'buka' | 'tutup' | 'semua' =
    sp.buka === 'tutup' || sp.buka === 'semua' ? sp.buka : 'buka';
  const page = Math.max(1, Number.parseInt(sp.halaman ?? '1', 10) || 1);

  const [categories, result] = await Promise.all([
    listActiveCategories(),
    listPublishedOpportunities({
      search,
      idKategori,
      tingkat,
      statusBuka,
      page,
    }),
  ]);

  const nowEpoch = result.asOfEpoch;

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Peluang lomba"
        description="Daftar kompetisi, beasiswa, dan seminar yang dibagikan Departemen Kompres serta Sistem Informasi."
        action={
          <Link href="/lapor/baru" className={buttonVariants({ variant: 'primary', size: 'lg' })}>
            Lapor lomba
          </Link>
        }
      />

      <OpportunityFilters
        basePath="/peluang"
        categories={categories}
        initialSearch={search}
        initialKategori={sp.kategori ?? ''}
        initialTingkat={sp.tingkat ?? ''}
        initialStatusBuka={statusBuka}
      />

      {result.items.length === 0 ? (
        <EmptyState
          message="Belum ada peluang yang dibuka."
          actionLabel={search || idKategori || tingkat || statusBuka !== 'buka' ? 'Lihat semua peluang' : 'Lapor lomba manual'}
          actionHref={search || idKategori || tingkat || statusBuka !== 'buka' ? '/peluang?buka=semua' : '/lapor/baru'}
        />
      ) : (
        <section aria-label="Daftar peluang" className="space-y-4">
          <p className="text-xs text-muted tabular-nums">
            Menampilkan {result.items.length} dari {result.total} peluang
          </p>

          <div className="border-t border-border">
            {result.items.map((item) => {
              const deadline = formatDeadlineRemaining(item.deadline_pendaftaran, nowEpoch);
              return (
                <LombaRow
                  key={item.id_kompetisi}
                  href={`/peluang/${item.slug}`}
                  title={item.nama_kompetisi}
                  organizer={item.penyelenggara}
                  level={item.tingkat}
                  category={item.kategori}
                  timeRemainingText={deadline.text}
                  isUrgent={deadline.isUrgent}
                  isClosed={!deadline.isOpen}
                />
              );
            })}
          </div>

          {result.totalPages > 1 ? (
            <nav
              aria-label="Navigasi halaman peluang"
              className="flex items-center justify-between gap-3 pt-2"
            >
              {result.page > 1 ? (
                <Link
                  href={buildPageHref(sp, result.page - 1)}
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
                  href={buildPageHref(sp, result.page + 1)}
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

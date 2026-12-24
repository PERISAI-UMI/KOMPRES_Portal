import Link from 'next/link';
import { IconPlus } from '@/components/icons';
import {
  EmptyState,
  LombaRow,
  PageHeader,
  buttonVariants,
} from '@/components/ui';
import { listMyParticipations } from '@/features/partisipasi/queries';
import { STAGE_SHORT_LABELS } from '@/features/partisipasi/schema';
import { requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Lomba saya' };

export default async function LombaSayaPage({
  searchParams,
}: {
  searchParams: Promise<{ halaman?: string }>;
}) {
  const session = await requirePermission('kompres:self:read');
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.halaman ?? '1', 10) || 1);

  const result = await listMyParticipations({
    idPerisai: session.idPerisai,
    page,
  });

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Lomba saya"
        description="Daftar semua lomba yang Anda laporkan atau ikuti sebagai anggota tim."
        action={
          result.items.length > 0 ? (
            <Link href="/lapor/baru" className={buttonVariants({ variant: 'primary', size: 'md' })}>
              <IconPlus size={16} />
              <span>Lapor lomba</span>
            </Link>
          ) : undefined
        }
      />

      {result.items.length === 0 ? (
        <EmptyState
          message="Belum ada lomba yang kamu laporkan. Laporkan lomba pertamamu."
          actionLabel="Lapor lomba"
          actionHref="/lapor/baru"
        />
      ) : (
        <section aria-label="Daftar lomba saya" className="space-y-4">
          <p className="text-xs text-muted tabular-nums">
            Menampilkan {result.items.length} dari {result.total} lomba
          </p>

          <div className="border-t border-border">
            {result.items.map((item) => (
              <LombaRow
                key={item.id_partisipasi}
                href={`/lomba-saya/${item.id_partisipasi}`}
                title={item.judul_kompetisi}
                organizer={item.penyelenggara}
                level={item.tingkat}
                category={item.kategoriLabel}
                stageLabel={STAGE_SHORT_LABELS[item.latestStage]}
                status={item.latestStatus}
              />
            ))}
          </div>

          {result.totalPages > 1 ? (
            <nav
              aria-label="Navigasi halaman lomba saya"
              className="flex items-center justify-between gap-3 pt-2"
            >
              {result.page > 1 ? (
                <Link
                  href={result.page - 1 === 1 ? '/lomba-saya' : `/lomba-saya?halaman=${result.page - 1}`}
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
                  href={`/lomba-saya?halaman=${result.page + 1}`}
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

import { PageHeader } from '@/components/ui';
import { CustomPointsQueue } from '@/features/psdm/components/custom-points-queue';
import { getPsdmCustomPointsData } from '@/features/psdm/queries';
import { requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Penetapan poin' };

export default async function PsdmPenetapanPoinPage() {
  await requirePermission('kompres:points:set');
  const { pending, recentDecisions } = await getPsdmCustomPointsData();

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-7">
      <PageHeader
        title="Penetapan poin khusus"
        description="Tetapkan poin untuk capaian lomba di luar tabel SOP (LAINNYA_PSDM) yang sudah diverifikasi Departemen Kompres."
      />

      <CustomPointsQueue pending={pending} recentDecisions={recentDecisions} />
    </main>
  );
}

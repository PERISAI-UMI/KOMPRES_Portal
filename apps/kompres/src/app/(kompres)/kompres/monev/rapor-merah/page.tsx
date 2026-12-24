import Link from 'next/link';
import { hasPermission } from '@perisai/permissions';
import { IconChevronLeft } from '@/components/icons';
import { RaporMerahManager } from '@/features/monev/components/rapor-merah-manager';
import { getAdminRaporMerahData } from '@/features/monev/queries';
import { hasKompresDocumentAuthority, requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rapor Merah' };

export default async function KompresRaporMerahPage() {
  const session = await requirePermission('kompres:monev:read');
  const data = await getAdminRaporMerahData();
  const canManage =
    hasKompresDocumentAuthority(session) &&
    hasPermission(session.permissions, 'kompres:monev:manage');

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-7">
      <header className="space-y-2">
        <Link
          href="/kompres/monev"
          className="inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-text"
        >
          <IconChevronLeft size={15} />
          <span>Kembali ke kelola monev</span>
        </Link>
        <div className="space-y-1">
          <h1 className="font-display text-xl font-extrabold text-text sm:text-2xl">
            Rapor Merah dan Treatment H+14
          </h1>
          <p className="text-sm text-muted">
            {data.periodeNama ? `Periode ${data.periodeNama} — ` : ''}
            Pengurus dengan 0–1 lomba masuk Treatment 14 hari. Jika belum memperbarui laporan lomba
            hingga tenggat, sistem memotong otomatis -25 poin.
          </p>
        </div>
      </header>

      <RaporMerahManager
        sessions={data.sessions}
        counts={data.counts}
        items={data.items}
        canManage={canManage}
      />
    </main>
  );
}

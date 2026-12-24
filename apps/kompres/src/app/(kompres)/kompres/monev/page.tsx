import { hasPermission } from '@perisai/permissions';
import { AdminMonevManager } from '@/features/monev/components/admin-monev-manager';
import { getAdminMonevDashboardData } from '@/features/monev/queries';
import { hasKompresDocumentAuthority, requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kelola monev' };

export default async function KompresMonevPage({
  searchParams,
}: {
  searchParams: Promise<{ sesi?: string }>;
}) {
  const session = await requirePermission('kompres:monev:read');
  const params = await searchParams;
  const sesiId = params.sesi ? Number.parseInt(params.sesi, 10) : undefined;
  const data = await getAdminMonevDashboardData(
    Number.isInteger(sesiId) && (sesiId ?? 0) > 0 ? sesiId : undefined,
  );

  const canManage =
    hasKompresDocumentAuthority(session) &&
    hasPermission(session.permissions, 'kompres:monev:manage');
  const canReadSensitive =
    hasKompresDocumentAuthority(session) &&
    hasPermission(session.permissions, 'kompres:monev:sensitive');

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-7">
      <header className="space-y-1">
        <h1 className="font-display text-xl font-extrabold text-text sm:text-2xl">
          Kelola monev
        </h1>
        <p className="text-sm text-muted">
          {data.periodeNama ? `Periode ${data.periodeNama} — ` : ''}
          Kelola sesi monev 2 bulanan, pantau pengurus yang belum mengisi, dan terbitkan Rapor
          Merah (0–1 lomba).
        </p>
      </header>

      <AdminMonevManager
        sessions={data.sessions}
        selectedSession={data.selectedSession}
        summary={data.summary}
        members={data.members}
        canManage={canManage}
        canReadSensitive={canReadSensitive}
      />
    </main>
  );
}

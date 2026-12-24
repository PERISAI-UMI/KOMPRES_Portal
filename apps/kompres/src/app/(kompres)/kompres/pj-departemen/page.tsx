import { hasPermission } from '@perisai/permissions';
import { PjManager } from '@/features/pj/components/pj-manager';
import { getPjDepartemenData } from '@/features/pj/queries';
import { hasKompresDocumentAuthority, requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'PJ per departemen' };

export default async function KompresPjDepartemenPage() {
  const session = await requirePermission('kompres:monev:read');
  const data = await getPjDepartemenData();
  const canManage =
    hasKompresDocumentAuthority(session) &&
    hasPermission(session.permissions, 'kompres:monev:manage');

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-7">
      <header className="space-y-1">
        <h1 className="font-display text-xl font-extrabold text-text sm:text-2xl">
          PJ per departemen
        </h1>
        <p className="text-sm text-muted">
          {data.periodeNama ? `Periode ${data.periodeNama} — ` : ''}
          Penugasan PJ Kompres untuk tiap departemen dan Trisula (One Team–One Departement).
        </p>
      </header>

      <PjManager
        assignments={data.assignments}
        departments={data.departments}
        members={data.members}
        canManage={canManage}
      />
    </main>
  );
}

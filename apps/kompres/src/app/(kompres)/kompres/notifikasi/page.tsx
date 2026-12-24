import { hasPermission } from '@perisai/permissions';
import { AccessDenied } from '@/components/ui/access-denied';
import { AdminNotificationDashboard } from '@/features/notifikasi/components/admin-notification-dashboard';
import { getNotificationAdminDashboard } from '@/features/notifikasi/queries';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Notifikasi keluar' };

export default async function KompresNotifikasiPage() {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:notify')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Pengelolaan notifikasi keluar hanya tersedia untuk pengurus Departemen Kompetisi dan Prestasi."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const data = await getNotificationAdminDashboard();
  return <AdminNotificationDashboard data={data} />;
}

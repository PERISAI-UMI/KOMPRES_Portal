import { hasPermission } from '@perisai/permissions';
import { AccessDenied } from '@/components/ui/access-denied';
import { ComposeNotificationForm } from '@/features/notifikasi/components/compose-notification-form';
import { getComposeRecipientOptions } from '@/features/notifikasi/queries';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kirim pesan' };

export default async function KompresNotifikasiBaruPage() {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:notify')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Pengiriman pesan hanya tersedia untuk pengurus Departemen Kompetisi dan Prestasi."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const options = await getComposeRecipientOptions();
  return <ComposeNotificationForm {...options} />;
}

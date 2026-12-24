import { hasPermission } from '@perisai/permissions';
import { AccessDenied } from '@/components/ui/access-denied';
import { CapaianManager } from '@/features/capaian/components/capaian-manager';
import { listAllCapaian } from '@/features/capaian/queries';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Katalog capaian' };

export default async function CapaianPage() {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:capaian:manage')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Pengelolaan katalog capaian hanya tersedia untuk pengurus Kompres yang berwenang."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const items = await listAllCapaian();
  return <CapaianManager items={items} />;
}

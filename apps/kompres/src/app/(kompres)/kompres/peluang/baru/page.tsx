import { hasPermission } from '@perisai/permissions';
import { AccessDenied } from '@/components/ui/access-denied';
import { OpportunityForm } from '@/features/kompetisi/components/opportunity-form';
import { listActiveCategories } from '@/features/kompetisi/queries';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tambah peluang' };

export default async function TambahPeluangPage() {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'opportunities:create')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Penambahan peluang hanya tersedia untuk pengurus Departemen Kompetisi dan Prestasi."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const categories = await listActiveCategories();
  return <OpportunityForm categories={categories} />;
}

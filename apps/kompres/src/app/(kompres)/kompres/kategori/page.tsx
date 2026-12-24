import { hasPermission } from '@perisai/permissions';
import { AccessDenied } from '@/components/ui/access-denied';
import { CategoryManager } from '@/features/kompetisi/components/category-manager';
import { listAllCategories } from '@/features/kompetisi/queries';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kategori lomba' };

export default async function KategoriPage() {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:categories:manage')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Pengelolaan kategori lomba hanya tersedia untuk pengurus Kompres yang berwenang."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const categories = await listAllCategories();
  return <CategoryManager categories={categories} />;
}

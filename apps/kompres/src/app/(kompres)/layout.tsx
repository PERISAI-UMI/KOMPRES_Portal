import { AccessDenied } from '@/components/ui/access-denied';
import { AppShell } from '@/components/ui/app-shell';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function RuangKompresLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();

  // Otoritas ketat di server: hanya pengurus Departemen KOMPRES (role KOMPRES_ADMIN)
  // yang boleh mengelola dokumen, verifikasi, peluang, capaian, dan kategori.
  if (!hasKompresDocumentAuthority(session)) {
    return (
      <AccessDenied
        title="Akses terbatas untuk Kompres"
        description="Hanya pengurus Departemen Kompetisi dan Prestasi yang memiliki otoritas mengelola dokumen, verifikasi, dan data pada ruang Kompres."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali ke ruang saya"
      />
    );
  }

  return (
    <AppShell session={session} area="kompres">
      {children}
    </AppShell>
  );
}

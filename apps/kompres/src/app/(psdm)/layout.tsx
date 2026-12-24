import { hasPermission } from '@perisai/permissions';
import { AccessDenied } from '@/components/ui/access-denied';
import { AppShell } from '@/components/ui/app-shell';
import { getDefaultHomePath, requireSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function RuangPsdmLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();

  if (!hasPermission(session.permissions, 'kompres:points:set')) {
    return (
      <AccessDenied
        title="Akses terbatas untuk PSDM"
        description="Halaman penetapan poin khusus hanya tersedia untuk pengurus PSDM yang berwenang."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali ke ruang saya"
      />
    );
  }

  return (
    <AppShell session={session} area="psdm">
      {children}
    </AppShell>
  );
}

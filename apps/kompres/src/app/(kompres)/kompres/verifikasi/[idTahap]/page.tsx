import { notFound } from 'next/navigation';
import { hasPermission } from '@perisai/permissions';
import { AccessDenied } from '@/components/ui/access-denied';
import { VerificationPanel } from '@/features/verifikasi/components/verification-panel';
import { getVerificationDetail } from '@/features/verifikasi/queries';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tinjau laporan' };

export default async function TinjauVerifikasiPage({
  params,
}: {
  params: Promise<{ idTahap: string }>;
}) {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:verify')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Peninjauan laporan hanya tersedia untuk pengurus Departemen Kompetisi dan Prestasi."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const { idTahap } = await params;
  const idNum = Number.parseInt(idTahap, 10);
  if (!Number.isInteger(idNum) || idNum <= 0) notFound();

  const detail = await getVerificationDetail(idNum, session.idPerisai);
  if (!detail) notFound();

  return <VerificationPanel detail={detail} />;
}

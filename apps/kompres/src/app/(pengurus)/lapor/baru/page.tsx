import { listActiveCategories } from '@/features/kompetisi/queries';
import { ReportWizard } from '@/features/partisipasi/components/report-wizard';
import {
  getReporterAutofillProfile,
  listActiveMembersForTeam,
  listSelectableOpportunities,
} from '@/features/partisipasi/queries';
import { requirePermission } from '@/lib/auth/session';
import { getTodayWitaIso } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Lapor lomba' };

export default async function LaporBaruPage({
  searchParams,
}: {
  searchParams: Promise<{ kompetisi?: string }>;
}) {
  const session = await requirePermission('kompres:self:write');
  const sp = await searchParams;

  const [profile, categories, opportunities, members] = await Promise.all([
    getReporterAutofillProfile(session.idPerisai),
    listActiveCategories(),
    listSelectableOpportunities(),
    listActiveMembersForTeam(session.idPerisai),
  ]);

  const prefillOpportunity = sp.kompetisi
    ? (opportunities.find((o) => o.slug === sp.kompetisi) ?? null)
    : null;

  const todayWita = getTodayWitaIso();

  const safeProfile = profile ?? {
    id_perisai: session.idPerisai,
    nama_lengkap: session.namaLengkap,
    nim: '-',
    departemen: null,
    jabatan: null,
    prodi: null,
    fakultas: null,
    periodeAktif: null,
  };

  return (
    <ReportWizard
      profile={safeProfile}
      categories={categories}
      opportunities={opportunities}
      members={members}
      todayWita={todayWita}
      prefillOpportunity={prefillOpportunity}
    />
  );
}

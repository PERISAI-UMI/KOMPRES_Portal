import { MemberMonevView } from '@/features/monev/components/member-monev-view';
import { TreatmentAlertBanner } from '@/features/monev/components/treatment-alert-banner';
import { getMemberMonevPageData } from '@/features/monev/queries';
import { requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Monev' };

export default async function MemberMonevPage() {
  const session = await requirePermission('kompres:self:write');
  const data = await getMemberMonevPageData(session.idPerisai);

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-7">
      <header className="space-y-1">
        <h1 className="font-display text-xl font-extrabold text-text sm:text-2xl">
          Monitoring dan evaluasi (Monev)
        </h1>
        <p className="text-sm text-muted">
          {data.periodeNama ? `Periode ${data.periodeNama} — ` : ''}
          Patokan indikator: Merah (0–1 lomba), Kuning (2 lomba), Hijau (≥ 3 lomba).
        </p>
      </header>

      {data.treatmentBanner ? (
        <TreatmentAlertBanner treatment={data.treatmentBanner} showMonevLink={false} />
      ) : null}

      <MemberMonevView
        jumlahLombaPeriodeIni={data.jumlahLombaPeriodeIni}
        indikatorSaatIni={data.indikatorSaatIni}
        openSession={data.openSession}
        existingOpenResponse={data.existingOpenResponse}
        teamParticipations={data.teamParticipations}
        history={data.history}
      />
    </main>
  );
}

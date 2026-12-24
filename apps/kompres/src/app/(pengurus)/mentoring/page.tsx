import { MemberMentoringView } from '@/features/mentoring/components/member-mentoring-view';
import { getMemberMentoringData } from '@/features/mentoring/queries';
import { requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mentoring' };

export default async function MemberMentoringPage() {
  const session = await requirePermission('kompres:self:write');
  const data = await getMemberMentoringData(session.idPerisai);

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-7">
      <header className="space-y-1">
        <h1 className="font-display text-xl font-extrabold text-text sm:text-2xl">
          Mentoring dan pendampingan
        </h1>
        <p className="text-sm text-muted">
          {data.periodeNama ? `Periode ${data.periodeNama} — ` : ''}
          Ajukan mentor karya, pantau jadwal pertemuan, dan perbarui progres PR bimbingan Anda.
        </p>
      </header>

      <MemberMentoringView
        categories={data.categories}
        myParticipations={data.myParticipations}
        requests={data.requests}
      />
    </main>
  );
}

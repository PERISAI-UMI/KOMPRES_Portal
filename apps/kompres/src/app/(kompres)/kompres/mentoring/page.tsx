import { AdminMentoringManager } from '@/features/mentoring/components/admin-mentoring-manager';
import { getAdminMentoringData } from '@/features/mentoring/queries';
import { requirePermission } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kelola mentoring' };

export default async function KompresMentoringPage() {
  await requirePermission('kompres:mentoring:manage');
  const data = await getAdminMentoringData();

  return (
    <main className="space-y-6 px-4 py-6 lg:px-8 lg:py-7">
      <header className="space-y-1">
        <h1 className="font-display text-xl font-extrabold text-text sm:text-2xl">
          Kelola mentoring
        </h1>
        <p className="text-sm text-muted">
          {data.periodeNama ? `Periode ${data.periodeNama} — ` : ''}
          Kelola direktori mentor, tugaskan pendamping, catat pertemuan, dan berikan PR tindak
          lanjut.
        </p>
      </header>

      <AdminMentoringManager
        mentors={data.mentors}
        requests={data.requests}
        members={data.members}
      />
    </main>
  );
}

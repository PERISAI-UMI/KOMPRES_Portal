import { notFound } from 'next/navigation';
import { hasPermission } from '@perisai/permissions';
import { AccessDenied } from '@/components/ui/access-denied';
import { OpportunityForm } from '@/features/kompetisi/components/opportunity-form';
import { getOpportunityById, listActiveCategories } from '@/features/kompetisi/queries';
import {
  epochToWitaIsoDate,
  formatOpportunityWhatsAppText,
} from '@/features/kompetisi/schema';
import {
  getDefaultHomePath,
  hasKompresDocumentAuthority,
  requireSession,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ubah peluang' };

export default async function UbahPeluangPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'opportunities:update')
  ) {
    return (
      <AccessDenied
        title="Akses terbatas"
        description="Perubahan peluang hanya tersedia untuk pengurus Departemen Kompetisi dan Prestasi."
        backHref={getDefaultHomePath(session)}
        backLabel="Kembali"
      />
    );
  }

  const { id } = await params;
  const idNum = Number.parseInt(id, 10);
  if (!Number.isInteger(idNum) || idNum <= 0) notFound();

  const [categories, opp] = await Promise.all([
    listActiveCategories(),
    getOpportunityById(idNum),
  ]);

  if (!opp) notFound();

  const appOrigin = (process.env.APP_ORIGIN?.trim() || '').replace(/\/+$/, '');
  const waText = formatOpportunityWhatsAppText({
    nama_kompetisi: opp.nama_kompetisi,
    penyelenggara: opp.penyelenggara,
    tingkat: opp.tingkat,
    kategori: opp.kategoriLabel,
    jenis_peserta: opp.jenis_peserta,
    deadline_pendaftaran: opp.deadline_pendaftaran,
    link_pendaftaran: opp.link_pendaftaran,
    link_panduan: opp.link_panduan,
    portalDetailUrl: appOrigin ? `${appOrigin}/peluang/${opp.slug}` : null,
  });

  return (
    <OpportunityForm
      categories={categories}
      canDelete={hasPermission(session.permissions, 'opportunities:delete')}
      waText={waText}
      initial={{
        id_kompetisi: opp.id_kompetisi,
        updated_at: opp.updated_at,
        nama_kompetisi: opp.nama_kompetisi,
        slug: opp.slug,
        penyelenggara: opp.penyelenggara,
        tipe: opp.tipe,
        id_kategori: opp.id_kategori,
        kategori: opp.kategori,
        tingkat: opp.tingkat,
        jenis_peserta: opp.jenis_peserta,
        deadline_date: epochToWitaIsoDate(opp.deadline_pendaftaran),
        tanggal_pelaksanaan: opp.tanggal_pelaksanaan ?? '',
        deskripsi: opp.deskripsi ?? '',
        link_pendaftaran: opp.link_pendaftaran ?? '',
        link_panduan: opp.link_panduan ?? '',
        link_poster: opp.link_poster ?? '',
        status: opp.status,
        participationCount: opp.participationCount,
      }}
    />
  );
}

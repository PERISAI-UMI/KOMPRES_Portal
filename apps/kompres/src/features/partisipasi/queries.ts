import { getDb } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import type { SessionUser } from '@/lib/auth/session';
import type { VerificationStatus } from '@/components/ui/status-badge';
import { cachedQuery } from '@/lib/cache';
import { getActivePeriodCached, listActiveMembersCached } from '@/lib/master-cache';
import type { ParticipationStage } from './schema';

export interface ReporterAutofillProfile {
  id_perisai: string;
  nama_lengkap: string;
  nim: string;
  departemen: string | null;
  jabatan: string | null;
  prodi: string | null;
  fakultas: string | null;
  periodeAktif: string | null;
}

interface RawAutofillProfileRow {
  id_perisai: string;
  nama_lengkap: string;
  nim: string;
  prodi: string | null;
  fakultas: string | null;
  departemen: string | null;
  jabatan: string | null;
}

export async function getReporterAutofillProfile(
  idPerisai: string,
): Promise<ReporterAutofillProfile | null> {
  const periode = await getActivePeriodCached();
  const activePeriodeId = periode?.id_periode ?? -1;

  return cachedQuery(`profile:autofill:${idPerisai}:${activePeriodeId}`, 30_000, async () => {
    const db = getDb();
    // 1 kueri SQL LEFT JOIN menggantikan 6 kueri berurutan Prisma include
    const rows = await db.$queryRaw<RawAutofillProfileRow[]>`
      SELECT
        m.id_perisai,
        m.nama_lengkap,
        m.nim,
        j.nama_jurusan AS prodi,
        f.nama_fakultas AS fakultas,
        d.nama_departemen AS departemen,
        jb.nama_jabatan AS jabatan
      FROM M_Anggota m
      LEFT JOIN M_Jurusan j ON j.id_jurusan = m.id_jurusan
      LEFT JOIN M_Fakultas f ON f.id_fakultas = j.id_fakultas
      LEFT JOIN T_Kepengurusan kp
        ON kp.id_perisai = m.id_perisai AND kp.id_periode = ${activePeriodeId} AND kp.status = 'aktif'
      LEFT JOIN M_Departemen d ON d.id_departemen = kp.id_departemen
      LEFT JOIN M_Jabatan jb ON jb.id_jabatan = kp.id_jabatan
      WHERE m.id_perisai = ${idPerisai}
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) return null;

    return {
      id_perisai: row.id_perisai,
      nama_lengkap: row.nama_lengkap,
      nim: row.nim,
      departemen: row.departemen,
      jabatan: row.jabatan,
      prodi: row.prodi,
      fakultas: row.fakultas,
      periodeAktif: periode?.nama_periode ?? null,
    };
  });
}

export interface SelectableOpportunity {
  id_kompetisi: number;
  slug: string;
  nama_kompetisi: string;
  penyelenggara: string;
  id_kategori: number | null;
  kategori: string;
  tingkat: string;
  jenis_peserta: string | null;
  deadline_pendaftaran: number | null;
}

interface RawSelectableOppRow {
  id_kompetisi: number | bigint;
  slug: string;
  nama_kompetisi: string;
  penyelenggara: string;
  id_kategori: number | bigint | null;
  kategori_label: string;
  tingkat: string;
  jenis_peserta: string | null;
  deadline_pendaftaran: number | bigint | null;
}

export function listSelectableOpportunities(): Promise<SelectableOpportunity[]> {
  return cachedQuery('opportunities:selectable', 30_000, async () => {
    const db = getDb();
    const rows = await db.$queryRaw<RawSelectableOppRow[]>`
      SELECT
        c.id_kompetisi,
        c.slug,
        c.nama_kompetisi,
        c.penyelenggara,
        c.id_kategori,
        COALESCE(k.nama_kategori, c.kategori) AS kategori_label,
        c.tingkat,
        c.jenis_peserta,
        c.deadline_pendaftaran
      FROM T_Kompetisi c
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = c.id_kategori
      WHERE c.status = 'published'
      ORDER BY c.deadline_pendaftaran DESC, c.created_at DESC
      LIMIT 100
    `;

    return rows.map((r) => ({
      id_kompetisi: Number(r.id_kompetisi),
      slug: r.slug,
      nama_kompetisi: r.nama_kompetisi,
      penyelenggara: r.penyelenggara,
      id_kategori: r.id_kategori !== null ? Number(r.id_kategori) : null,
      kategori: r.kategori_label,
      tingkat: r.tingkat,
      jenis_peserta: r.jenis_peserta,
      deadline_pendaftaran:
        r.deadline_pendaftaran !== null ? Number(r.deadline_pendaftaran) : null,
    }));
  });
}

export interface SelectableMember {
  id_perisai: string;
  nama_lengkap: string;
  nim: string;
}

export async function listActiveMembersForTeam(
  excludeIdPerisai?: string,
): Promise<SelectableMember[]> {
  const members = await listActiveMembersCached();
  if (!excludeIdPerisai) return members;
  return members.filter((m) => m.id_perisai !== excludeIdPerisai);
}

export interface MyParticipationListItem {
  id_partisipasi: number;
  judul_kompetisi: string;
  penyelenggara: string | null;
  tingkat: string;
  kategoriLabel: string;
  jenis_peserta: string;
  memberCount: number;
  latestStage: ParticipationStage;
  latestStatus: VerificationStatus;
  updated_at: number;
}

const STAGE_RANK: Record<ParticipationStage, number> = {
  submit: 1,
  finalis: 2,
  pemenang: 3,
};

interface RawMyParticipationRow {
  id_partisipasi: number | bigint;
  judul_kompetisi: string;
  penyelenggara: string | null;
  tingkat: string;
  kategori_label: string;
  jenis_peserta: string;
  member_count: number | bigint;
  latest_stage: string | null;
  latest_status: string | null;
  updated_at: number | bigint;
}

export async function listMyParticipations(params: {
  idPerisai: string;
  page?: number;
  pageSize?: number;
}) {
  const db = getDb();
  const pageSize = params.pageSize ?? 10;
  const page = Math.max(1, params.page ?? 1);
  const offset = (page - 1) * pageSize;

  // 2 kueri SQL paralel (1 RTT) menggantikan 4-5 kueri nested Prisma include
  const [countRows, rows] = await Promise.all([
    db.$queryRaw<Array<{ cnt: number | bigint }>>`
      SELECT COUNT(*) AS cnt
      FROM T_Partisipasi_Lomba p
      WHERE p.id_pelapor = ${params.idPerisai}
         OR EXISTS (
           SELECT 1 FROM T_Partisipasi_Anggota pa
           WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${params.idPerisai}
         )
    `,
    db.$queryRaw<RawMyParticipationRow[]>`
      SELECT
        p.id_partisipasi,
        p.judul_kompetisi,
        p.penyelenggara,
        p.tingkat,
        COALESCE(k.nama_kategori, p.kategori_lain, 'Lainnya') AS kategori_label,
        p.jenis_peserta,
        (SELECT COUNT(*) FROM T_Partisipasi_Anggota pa2 WHERE pa2.id_partisipasi = p.id_partisipasi) AS member_count,
        (SELECT t.tahap FROM T_Partisipasi_Tahap t
         WHERE t.id_partisipasi = p.id_partisipasi
         ORDER BY CASE t.tahap WHEN 'pemenang' THEN 3 WHEN 'finalis' THEN 2 ELSE 1 END DESC, t.id_tahap DESC
         LIMIT 1) AS latest_stage,
        (SELECT t.status_verifikasi FROM T_Partisipasi_Tahap t
         WHERE t.id_partisipasi = p.id_partisipasi
         ORDER BY CASE t.tahap WHEN 'pemenang' THEN 3 WHEN 'finalis' THEN 2 ELSE 1 END DESC, t.id_tahap DESC
         LIMIT 1) AS latest_status,
        p.updated_at
      FROM T_Partisipasi_Lomba p
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = p.id_kategori
      WHERE p.id_pelapor = ${params.idPerisai}
         OR EXISTS (
           SELECT 1 FROM T_Partisipasi_Anggota pa
           WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${params.idPerisai}
         )
      ORDER BY p.updated_at DESC, p.id_partisipasi DESC
      LIMIT ${pageSize} OFFSET ${offset}
    `,
  ]);

  const total = Number(countRows[0]?.cnt ?? 0);
  const items: MyParticipationListItem[] = rows.map((row) => ({
    id_partisipasi: Number(row.id_partisipasi),
    judul_kompetisi: row.judul_kompetisi,
    penyelenggara: row.penyelenggara,
    tingkat: row.tingkat,
    kategoriLabel: row.kategori_label,
    jenis_peserta: row.jenis_peserta,
    memberCount: Number(row.member_count),
    latestStage: (row.latest_stage as ParticipationStage) ?? 'submit',
    latestStatus: (row.latest_status as VerificationStatus) ?? 'menunggu',
    updated_at: Number(row.updated_at),
  }));

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getParticipationDetailForUser(
  idPartisipasi: number,
  session: SessionUser,
) {
  const db = getDb();
  const row = await db.t_Partisipasi_Lomba.findUnique({
    where: { id_partisipasi: idPartisipasi },
    include: {
      M_Periode: { select: { nama_periode: true } },
      M_Departemen: { select: { nama_departemen: true } },
      M_Kategori_Lomba: { select: { nama_kategori: true } },
      T_Kompetisi: { select: { id_kompetisi: true, slug: true, nama_kompetisi: true } },
      T_Partisipasi_Anggota: {
        orderBy: [{ peran: 'desc' }, { id_partisipasi_anggota: 'asc' }],
      },
      T_Partisipasi_Tahap: {
        include: {
          M_Capaian_Lomba: { select: { kode: true, nama: true, poin: true, sop_ref: true } },
          T_Partisipasi_Berkas: {
            orderBy: [{ jenis_berkas: 'asc' }, { urutan: 'asc' }],
            include: {
              T_Media: {
                select: {
                  id_media: true,
                  nama_berkas: true,
                  url: true,
                  tipe_mime: true,
                  ukuran_byte: true,
                },
              },
            },
          },
          T_Poin_Lomba: {
            select: {
              id_perisai: true,
              jenis_poin: true,
              poin_didapat: true,
              keterangan: true,
            },
          },
        },
      },
    },
  });

  if (!row) return null;

  const isMember =
    row.id_pelapor === session.idPerisai ||
    row.T_Partisipasi_Anggota.some((a) => a.id_perisai === session.idPerisai);
  const canReadAll =
    session.isKompresAdmin || hasPermission(session.permissions, 'kompres:read_all');

  if (!isMember && !canReadAll) {
    return null;
  }

  const orderedStages = [...row.T_Partisipasi_Tahap].sort(
    (a, b) =>
      (STAGE_RANK[a.tahap as ParticipationStage] ?? 0) -
      (STAGE_RANK[b.tahap as ParticipationStage] ?? 0),
  );

  return {
    ...row,
    isMember,
    kategoriLabel: row.M_Kategori_Lomba?.nama_kategori ?? row.kategori_lain ?? 'Lainnya',
    stages: orderedStages,
  };
}

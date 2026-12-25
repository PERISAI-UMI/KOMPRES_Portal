import {
  asc,
  desc,
  eq,
  getDb,
  inArray,
  M_Capaian_Lomba,
  M_Departemen,
  M_Kategori_Lomba,
  M_Periode,
  sql,
  T_Kompetisi,
  T_Media,
  T_Partisipasi_Anggota,
  T_Partisipasi_Berkas,
  T_Partisipasi_Lomba,
  T_Partisipasi_Tahap,
  T_Poin_Lomba,
} from '@perisai/db';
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
    const rows = await db.all<RawAutofillProfileRow>(sql`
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
    `);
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
    const rows = await db.all<RawSelectableOppRow>(sql`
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
    `);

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
    db.all<{ cnt: number | bigint }>(sql`
      SELECT COUNT(*) AS cnt
      FROM T_Partisipasi_Lomba p
      WHERE p.id_pelapor = ${params.idPerisai}
         OR EXISTS (
           SELECT 1 FROM T_Partisipasi_Anggota pa
           WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${params.idPerisai}
         )
    `),
    db.all<RawMyParticipationRow>(sql`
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
    `),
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
  const [baseRows, anggotaRows, tahapRows] = await Promise.all([
    db
      .select({
        partisipasi: T_Partisipasi_Lomba,
        periode_nama: M_Periode.nama_periode,
        departemen_nama: M_Departemen.nama_departemen,
        kategori_nama: M_Kategori_Lomba.nama_kategori,
        kompetisi_id: T_Kompetisi.id_kompetisi,
        kompetisi_slug: T_Kompetisi.slug,
        kompetisi_nama: T_Kompetisi.nama_kompetisi,
      })
      .from(T_Partisipasi_Lomba)
      .innerJoin(M_Periode, eq(M_Periode.id_periode, T_Partisipasi_Lomba.id_periode))
      .leftJoin(M_Departemen, eq(M_Departemen.id_departemen, T_Partisipasi_Lomba.id_departemen))
      .leftJoin(M_Kategori_Lomba, eq(M_Kategori_Lomba.id_kategori, T_Partisipasi_Lomba.id_kategori))
      .leftJoin(T_Kompetisi, eq(T_Kompetisi.id_kompetisi, T_Partisipasi_Lomba.id_kompetisi))
      .where(eq(T_Partisipasi_Lomba.id_partisipasi, idPartisipasi))
      .limit(1),
    db
      .select()
      .from(T_Partisipasi_Anggota)
      .where(eq(T_Partisipasi_Anggota.id_partisipasi, idPartisipasi))
      .orderBy(desc(T_Partisipasi_Anggota.peran), asc(T_Partisipasi_Anggota.id_partisipasi_anggota)),
    db
      .select({
        tahap: T_Partisipasi_Tahap,
        cap_kode: M_Capaian_Lomba.kode,
        cap_nama: M_Capaian_Lomba.nama,
        cap_poin: M_Capaian_Lomba.poin,
        cap_sop_ref: M_Capaian_Lomba.sop_ref,
      })
      .from(T_Partisipasi_Tahap)
      .leftJoin(M_Capaian_Lomba, eq(M_Capaian_Lomba.id_capaian, T_Partisipasi_Tahap.id_capaian))
      .where(eq(T_Partisipasi_Tahap.id_partisipasi, idPartisipasi)),
  ]);

  const base = baseRows[0];
  if (!base) return null;

  const row = base.partisipasi;
  const isMember =
    row.id_pelapor === session.idPerisai ||
    anggotaRows.some((a) => a.id_perisai === session.idPerisai);
  const canReadAll =
    session.isKompresAdmin || hasPermission(session.permissions, 'kompres:read_all');

  if (!isMember && !canReadAll) {
    return null;
  }

  const tahapIds = tahapRows.map((t) => t.tahap.id_tahap);
  const [berkasRows, poinRows] =
    tahapIds.length > 0
      ? await Promise.all([
          db
            .select({
              berkas: T_Partisipasi_Berkas,
              media_id: T_Media.id_media,
              media_nama: T_Media.nama_berkas,
              media_url: T_Media.url,
              media_mime: T_Media.tipe_mime,
              media_size: T_Media.ukuran_byte,
            })
            .from(T_Partisipasi_Berkas)
            .innerJoin(T_Media, eq(T_Media.id_media, T_Partisipasi_Berkas.id_media))
            .where(inArray(T_Partisipasi_Berkas.id_tahap, tahapIds))
            .orderBy(asc(T_Partisipasi_Berkas.jenis_berkas), asc(T_Partisipasi_Berkas.urutan)),
          db
            .select({
              id_tahap: T_Poin_Lomba.id_tahap,
              id_perisai: T_Poin_Lomba.id_perisai,
              jenis_poin: T_Poin_Lomba.jenis_poin,
              poin_didapat: T_Poin_Lomba.poin_didapat,
              keterangan: T_Poin_Lomba.keterangan,
            })
            .from(T_Poin_Lomba)
            .where(inArray(T_Poin_Lomba.id_tahap, tahapIds)),
        ])
      : [[], []];

  const berkasByTahap = new Map<
    number,
    Array<
      typeof T_Partisipasi_Berkas.$inferSelect & {
        T_Media: {
          id_media: string;
          nama_berkas: string;
          url: string;
          tipe_mime: string;
          ukuran_byte: number;
        };
      }
    >
  >();
  for (const b of berkasRows) {
    const list = berkasByTahap.get(b.berkas.id_tahap) ?? [];
    list.push({
      ...b.berkas,
      T_Media: {
        id_media: b.media_id,
        nama_berkas: b.media_nama,
        url: b.media_url,
        tipe_mime: b.media_mime,
        ukuran_byte: b.media_size,
      },
    });
    berkasByTahap.set(b.berkas.id_tahap, list);
  }

  const poinByTahap = new Map<
    number,
    Array<{ id_perisai: string; jenis_poin: string; poin_didapat: number; keterangan: string }>
  >();
  for (const p of poinRows) {
    const list = poinByTahap.get(p.id_tahap) ?? [];
    list.push({
      id_perisai: p.id_perisai,
      jenis_poin: p.jenis_poin,
      poin_didapat: p.poin_didapat,
      keterangan: p.keterangan,
    });
    poinByTahap.set(p.id_tahap, list);
  }

  const enrichedStages = tahapRows.map((t) => ({
    ...t.tahap,
    M_Capaian_Lomba:
      t.cap_kode !== null && t.cap_nama !== null && t.cap_sop_ref !== null
        ? {
            kode: t.cap_kode,
            nama: t.cap_nama,
            poin: t.cap_poin,
            sop_ref: t.cap_sop_ref,
          }
        : null,
    T_Partisipasi_Berkas: berkasByTahap.get(t.tahap.id_tahap) ?? [],
    T_Poin_Lomba: poinByTahap.get(t.tahap.id_tahap) ?? [],
  }));

  const orderedStages = [...enrichedStages].sort(
    (a, b) =>
      (STAGE_RANK[a.tahap as ParticipationStage] ?? 0) -
      (STAGE_RANK[b.tahap as ParticipationStage] ?? 0),
  );

  return {
    ...row,
    M_Periode: { nama_periode: base.periode_nama },
    M_Departemen: base.departemen_nama ? { nama_departemen: base.departemen_nama } : null,
    M_Kategori_Lomba: base.kategori_nama ? { nama_kategori: base.kategori_nama } : null,
    T_Kompetisi:
      base.kompetisi_id !== null && base.kompetisi_slug !== null && base.kompetisi_nama !== null
        ? {
            id_kompetisi: base.kompetisi_id,
            slug: base.kompetisi_slug,
            nama_kompetisi: base.kompetisi_nama,
          }
        : null,
    T_Partisipasi_Anggota: anggotaRows,
    T_Partisipasi_Tahap: enrichedStages,
    isMember,
    kategoriLabel: base.kategori_nama ?? row.kategori_lain ?? 'Lainnya',
    stages: orderedStages,
  };
}

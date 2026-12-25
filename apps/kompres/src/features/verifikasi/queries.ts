import { formatInTimeZone } from 'date-fns-tz';
import {
  and,
  asc,
  desc,
  eq,
  getDb,
  M_Anggota,
  M_Capaian_Lomba,
  M_Departemen,
  M_Kategori_Lomba,
  M_Periode,
  ne,
  sql,
  T_Media,
  T_Partisipasi_Anggota,
  T_Partisipasi_Berkas,
  T_Partisipasi_Lomba,
  T_Partisipasi_Tahap,
  T_Poin_Lomba,
} from '@perisai/db';
import type { VerificationStatus } from '@/components/ui/status-badge';
import type { ParticipationStage } from '@/features/partisipasi/schema';
import { buildRecentMonthBuckets, epochToWitaMonthKey } from '@/lib/charts';
import { listActiveDepartmentsCached } from '@/lib/master-cache';
import { TIMEZONE } from '@/lib/time';
import { isVerifierInvolved, suggestCapaianCode } from './rules';

export interface VerificationQueueRow {
  id_tahap: number;
  id_partisipasi: number;
  judul_kompetisi: string;
  tingkat: string;
  kategoriLabel: string;
  tahap: ParticipationStage;
  tanggal: string;
  status_verifikasi: VerificationStatus;
  pelaporNama: string;
  departemenNama: string;
  jenis_peserta: string;
  memberCount: number;
  berkasCount: number;
  created_at: number;
  isSelfInvolved: boolean;
}

interface RawQueueRow {
  id_tahap: number | bigint;
  id_partisipasi: number | bigint;
  judul_kompetisi: string;
  tingkat: string;
  kategori_label: string;
  tahap: string;
  tanggal: string;
  status_verifikasi: string;
  id_pelapor: string | null;
  pelapor_nama: string | null;
  departemen_nama: string | null;
  jenis_peserta: string;
  member_count: number | bigint;
  member_prns: string | null;
  berkas_count: number | bigint;
  created_at: number | bigint;
}

interface RawClosingSoonRow {
  id_kompetisi: number | bigint;
  slug: string;
  nama_kompetisi: string;
  penyelenggara: string;
  tingkat: string;
  kategori_label: string;
  deadline_pendaftaran: number | bigint | null;
}

function mapRawQueueRow(row: RawQueueRow, verifierPrn: string): VerificationQueueRow {
  const memberPrns = row.member_prns
    ? row.member_prns.split(',').filter((v) => v.length > 0)
    : [];
  return {
    id_tahap: Number(row.id_tahap),
    id_partisipasi: Number(row.id_partisipasi),
    judul_kompetisi: row.judul_kompetisi,
    tingkat: row.tingkat,
    kategoriLabel: row.kategori_label,
    tahap: row.tahap as ParticipationStage,
    tanggal: row.tanggal,
    status_verifikasi: row.status_verifikasi as VerificationStatus,
    pelaporNama: row.pelapor_nama ?? 'Pengurus',
    departemenNama: row.departemen_nama ?? 'Pengurus Inti',
    jenis_peserta: row.jenis_peserta,
    memberCount: Number(row.member_count),
    berkasCount: Number(row.berkas_count),
    created_at: Number(row.created_at),
    isSelfInvolved: isVerifierInvolved({
      verifierPrn,
      idPelapor: row.id_pelapor,
      memberPrns,
    }),
  };
}

interface RawStageCreatedRow {
  created_at: number | bigint;
  status_verifikasi: string;
}

interface RawDeptCountRow {
  id_departemen: number | bigint;
  nama_departemen: string;
  singkatan: string | null;
  total: number | bigint;
}

interface RawStatusStageCountRow {
  status_verifikasi: string;
  tahap: string;
  cnt: number | bigint;
}

export async function getKompresDashboardStats(verifierPrn: string) {
  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  const sevenDaysAhead = nowEpoch + 7 * 86_400;

  // Awal bulan ini & 6 bulan terakhir di WITA
  const monthPrefix = formatInTimeZone(new Date(nowEpoch * 1000), TIMEZONE, 'yyyy-MM');
  const monthStartEpoch = Math.floor(Date.parse(`${monthPrefix}-01T00:00:00+08:00`) / 1000);
  const buckets = buildRecentMonthBuckets(nowEpoch, 6);
  const earliestEpoch = buckets[0]?.startEpoch ?? nowEpoch - 180 * 86_400;

  // Semua agregasi & daftar berjalan paralel dalam 1 RTT
  const [
    countsRows,
    closingSoon,
    oldestPendingRows,
    recentStageRows,
    deptRows,
    statusStageRows,
  ] = await Promise.all([
    db.all<{ pending_cnt: number | bigint; monthly_cnt: number | bigint }>(sql`
      SELECT
        (SELECT COUNT(*) FROM T_Partisipasi_Tahap WHERE status_verifikasi = 'menunggu') AS pending_cnt,
        (SELECT COUNT(*) FROM T_Partisipasi_Lomba WHERE created_at >= ${monthStartEpoch}) AS monthly_cnt
    `),
    db.all<RawClosingSoonRow>(sql`
      SELECT c.id_kompetisi, c.slug, c.nama_kompetisi, c.penyelenggara, c.tingkat,
             COALESCE(k.nama_kategori, c.kategori) AS kategori_label,
             c.deadline_pendaftaran
      FROM T_Kompetisi c
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = c.id_kategori
      WHERE c.status = 'published'
        AND c.deadline_pendaftaran >= ${nowEpoch}
        AND c.deadline_pendaftaran <= ${sevenDaysAhead}
      ORDER BY c.deadline_pendaftaran ASC
      LIMIT 5
    `),
    db.all<RawQueueRow>(sql`
      SELECT
        t.id_tahap,
        p.id_partisipasi,
        p.judul_kompetisi,
        p.tingkat,
        COALESCE(k.nama_kategori, p.kategori_lain, 'Lainnya') AS kategori_label,
        t.tahap,
        t.tanggal,
        t.status_verifikasi,
        p.id_pelapor,
        m.nama_lengkap AS pelapor_nama,
        d.nama_departemen AS departemen_nama,
        p.jenis_peserta,
        (SELECT COUNT(*) FROM T_Partisipasi_Anggota pa WHERE pa.id_partisipasi = p.id_partisipasi) AS member_count,
        (SELECT GROUP_CONCAT(pa.id_perisai) FROM T_Partisipasi_Anggota pa WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai IS NOT NULL) AS member_prns,
        (SELECT COUNT(*) FROM T_Partisipasi_Berkas b WHERE b.id_tahap = t.id_tahap) AS berkas_count,
        t.created_at
      FROM T_Partisipasi_Tahap t
      JOIN T_Partisipasi_Lomba p ON p.id_partisipasi = t.id_partisipasi
      LEFT JOIN M_Anggota m ON m.id_perisai = p.id_pelapor
      LEFT JOIN M_Departemen d ON d.id_departemen = p.id_departemen
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = p.id_kategori
      WHERE t.status_verifikasi = 'menunggu'
      ORDER BY t.created_at ASC
      LIMIT 5
    `),
    db.all<RawStageCreatedRow>(sql`
      SELECT created_at, status_verifikasi
      FROM T_Partisipasi_Tahap
      WHERE created_at >= ${earliestEpoch}
    `),
    db.all<RawDeptCountRow>(sql`
      SELECT
        d.id_departemen,
        d.nama_departemen,
        d.singkatan,
        COUNT(p.id_partisipasi) AS total
      FROM M_Departemen d
      LEFT JOIN T_Partisipasi_Lomba p ON p.id_departemen = d.id_departemen
      WHERE d.is_active = 1
      GROUP BY d.id_departemen, d.nama_departemen, d.singkatan
      ORDER BY total DESC, d.urutan ASC
    `),
    db.all<RawStatusStageCountRow>(sql`
      SELECT status_verifikasi, tahap, COUNT(*) AS cnt
      FROM T_Partisipasi_Tahap
      GROUP BY status_verifikasi, tahap
    `),
  ]);

  const trendMap = new Map(
    buckets.map((b) => [b.key, { key: b.key, label: b.label, primary: 0, secondary: 0 }]),
  );
  for (const row of recentStageRows) {
    const slot = trendMap.get(epochToWitaMonthKey(Number(row.created_at)));
    if (!slot) continue;
    if (row.status_verifikasi === 'terverifikasi') {
      slot.primary += 1;
    } else {
      slot.secondary += 1;
    }
  }
  const monthlyReportTrend = buckets.map((b) => trendMap.get(b.key)!);

  const statusTotals = { terverifikasi: 0, menunggu: 0, ditolak: 0 };
  const verifiedStageTotals = { submit: 0, finalis: 0, pemenang: 0 };
  for (const row of statusStageRows) {
    const cnt = Number(row.cnt);
    if (row.status_verifikasi === 'terverifikasi') {
      statusTotals.terverifikasi += cnt;
      if (row.tahap === 'submit' || row.tahap === 'finalis' || row.tahap === 'pemenang') {
        verifiedStageTotals[row.tahap] += cnt;
      }
    } else if (row.status_verifikasi === 'menunggu') {
      statusTotals.menunggu += cnt;
    } else if (row.status_verifikasi === 'ditolak') {
      statusTotals.ditolak += cnt;
    }
  }

  const departmentStats = deptRows.map((d) => ({
    id: String(d.id_departemen),
    label: d.singkatan || d.nama_departemen,
    fullName: d.nama_departemen,
    value: Number(d.total),
  }));

  const oldestPending: VerificationQueueRow[] = oldestPendingRows.map((row) =>
    mapRawQueueRow(row, verifierPrn),
  );

  return {
    asOfEpoch: nowEpoch,
    pendingCount: Number(countsRows[0]?.pending_cnt ?? 0),
    monthlyParticipations: Number(countsRows[0]?.monthly_cnt ?? 0),
    closingSoonCount: closingSoon.length,
    monthlyReportTrend,
    statusTotals,
    verifiedStageTotals,
    departmentStats,
    closingSoon: closingSoon.map((c) => ({
      id_kompetisi: Number(c.id_kompetisi),
      slug: c.slug,
      nama_kompetisi: c.nama_kompetisi,
      penyelenggara: c.penyelenggara,
      tingkat: c.tingkat,
      kategori: c.kategori_label,
      deadline_pendaftaran: c.deadline_pendaftaran !== null ? Number(c.deadline_pendaftaran) : null,
    })),
    oldestPending,
  };
}

export async function listVerificationQueue(params: {
  verifierPrn: string;
  status?: VerificationStatus;
  tahap?: ParticipationStage;
  idDepartemen?: number;
}) {
  const db = getDb();
  const status = params.status ?? 'menunggu';

  const conditions = [sql`t.status_verifikasi = ${status}`];
  if (params.tahap) {
    conditions.push(sql`t.tahap = ${params.tahap}`);
  }
  if (params.idDepartemen) {
    conditions.push(sql`p.id_departemen = ${params.idDepartemen}`);
  }

  const whereClause = sql.join(conditions, sql` AND `);
  const orderClause =
    status === 'menunggu'
      ? sql`t.created_at ASC`
      : sql`t.diverifikasi_pada DESC, t.id_tahap DESC`;

  // 1 RTT paralel dengan departemen dari cache + 1 SQL JOIN antrean
  const [departments, rows, pendingRows] = await Promise.all([
    listActiveDepartmentsCached(),
    db.all<RawQueueRow>(sql`
      SELECT
        t.id_tahap,
        p.id_partisipasi,
        p.judul_kompetisi,
        p.tingkat,
        COALESCE(k.nama_kategori, p.kategori_lain, 'Lainnya') AS kategori_label,
        t.tahap,
        t.tanggal,
        t.status_verifikasi,
        p.id_pelapor,
        m.nama_lengkap AS pelapor_nama,
        d.nama_departemen AS departemen_nama,
        p.jenis_peserta,
        (SELECT COUNT(*) FROM T_Partisipasi_Anggota pa WHERE pa.id_partisipasi = p.id_partisipasi) AS member_count,
        (SELECT GROUP_CONCAT(pa.id_perisai) FROM T_Partisipasi_Anggota pa WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai IS NOT NULL) AS member_prns,
        (SELECT COUNT(*) FROM T_Partisipasi_Berkas b WHERE b.id_tahap = t.id_tahap) AS berkas_count,
        t.created_at
      FROM T_Partisipasi_Tahap t
      JOIN T_Partisipasi_Lomba p ON p.id_partisipasi = t.id_partisipasi
      LEFT JOIN M_Anggota m ON m.id_perisai = p.id_pelapor
      LEFT JOIN M_Departemen d ON d.id_departemen = p.id_departemen
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = p.id_kategori
      WHERE ${whereClause}
      ORDER BY ${orderClause}
      LIMIT 100
    `),
    db.all<{ cnt: number | bigint }>(sql`
      SELECT COUNT(*) AS cnt FROM T_Partisipasi_Tahap WHERE status_verifikasi = 'menunggu'
    `),
  ]);

  const items: VerificationQueueRow[] = rows.map((row) =>
    mapRawQueueRow(row, params.verifierPrn),
  );

  return { departments, items, pendingTotal: Number(pendingRows[0]?.cnt ?? 0) };
}

export async function getVerificationDetail(idTahap: number, verifierPrn: string) {
  const db = getDb();
  const [stageRows, berkasRows, capaianList] = await Promise.all([
    db
      .select({
        stage: T_Partisipasi_Tahap,
        partisipasi: T_Partisipasi_Lomba,
        periode_nama: M_Periode.nama_periode,
        departemen_nama: M_Departemen.nama_departemen,
        kategori_nama: M_Kategori_Lomba.nama_kategori,
        kategori_is_utama: M_Kategori_Lomba.is_utama,
        pelapor_nama: M_Anggota.nama_lengkap,
      })
      .from(T_Partisipasi_Tahap)
      .innerJoin(
        T_Partisipasi_Lomba,
        eq(T_Partisipasi_Lomba.id_partisipasi, T_Partisipasi_Tahap.id_partisipasi),
      )
      .innerJoin(M_Periode, eq(M_Periode.id_periode, T_Partisipasi_Lomba.id_periode))
      .leftJoin(M_Departemen, eq(M_Departemen.id_departemen, T_Partisipasi_Lomba.id_departemen))
      .leftJoin(M_Kategori_Lomba, eq(M_Kategori_Lomba.id_kategori, T_Partisipasi_Lomba.id_kategori))
      .leftJoin(M_Anggota, eq(M_Anggota.id_perisai, T_Partisipasi_Lomba.id_pelapor))
      .where(eq(T_Partisipasi_Tahap.id_tahap, idTahap))
      .limit(1),
    db
      .select({
        id_berkas: T_Partisipasi_Berkas.id_berkas,
        jenis_berkas: T_Partisipasi_Berkas.jenis_berkas,
        id_media: T_Media.id_media,
        nama_berkas: T_Media.nama_berkas,
        url: T_Media.url,
        tipe_mime: T_Media.tipe_mime,
        ukuran_byte: T_Media.ukuran_byte,
      })
      .from(T_Partisipasi_Berkas)
      .innerJoin(T_Media, eq(T_Media.id_media, T_Partisipasi_Berkas.id_media))
      .where(eq(T_Partisipasi_Berkas.id_tahap, idTahap))
      .orderBy(asc(T_Partisipasi_Berkas.jenis_berkas), asc(T_Partisipasi_Berkas.urutan)),
    db
      .select({
        id_capaian: M_Capaian_Lomba.id_capaian,
        kode: M_Capaian_Lomba.kode,
        nama: M_Capaian_Lomba.nama,
        tahap: M_Capaian_Lomba.tahap,
        poin: M_Capaian_Lomba.poin,
        sop_ref: M_Capaian_Lomba.sop_ref,
      })
      .from(M_Capaian_Lomba)
      .where(and(eq(M_Capaian_Lomba.is_active, 1), eq(M_Capaian_Lomba.is_v1, 1)))
      .orderBy(asc(M_Capaian_Lomba.urutan), asc(M_Capaian_Lomba.id_capaian)),
  ]);

  const base = stageRows[0];
  if (!base) return null;

  const stage = base.stage;
  const p = base.partisipasi;

  const [memberRows, bonusRows] = await Promise.all([
    db
      .select({
        id_perisai: T_Partisipasi_Anggota.id_perisai,
        nama_anggota: T_Partisipasi_Anggota.nama_anggota,
        peran: T_Partisipasi_Anggota.peran,
      })
      .from(T_Partisipasi_Anggota)
      .where(eq(T_Partisipasi_Anggota.id_partisipasi, p.id_partisipasi))
      .orderBy(desc(T_Partisipasi_Anggota.peran), asc(T_Partisipasi_Anggota.id_partisipasi_anggota)),
    db
      .select({ id_poin: T_Poin_Lomba.id_poin })
      .from(T_Poin_Lomba)
      .where(
        and(
          eq(T_Poin_Lomba.id_partisipasi, p.id_partisipasi),
          eq(T_Poin_Lomba.jenis_poin, 'bonus_ketua_tim'),
          ne(T_Poin_Lomba.id_tahap, stage.id_tahap),
        ),
      )
      .limit(1),
  ]);

  const isSelfInvolved = isVerifierInvolved({
    verifierPrn,
    idPelapor: p.id_pelapor,
    memberPrns: memberRows.map((a) => a.id_perisai),
  });

  const isKategoriUtama = base.kategori_is_utama === 1;
  const suggestedCode = suggestCapaianCode({
    tahap: stage.tahap as ParticipationStage,
    tingkat: p.tingkat,
    kodePeringkat: stage.kode_peringkat,
    isKategoriUtama,
  });

  const suggestedCapaian =
    capaianList.find((c) => c.kode === suggestedCode) ??
    capaianList.find((c) => c.tahap === stage.tahap) ??
    capaianList[0] ??
    null;

  return {
    id_tahap: stage.id_tahap,
    id_partisipasi: p.id_partisipasi,
    tahap: stage.tahap as ParticipationStage,
    tanggal: stage.tanggal,
    kode_peringkat: stage.kode_peringkat,
    label_peringkat: stage.label_peringkat,
    status_verifikasi: stage.status_verifikasi as VerificationStatus,
    status_poin: stage.status_poin,
    catatan_verifikasi: stage.catatan_verifikasi,
    id_capaian: stage.id_capaian,
    created_at: stage.created_at,
    judul_kompetisi: p.judul_kompetisi,
    penyelenggara: p.penyelenggara,
    judul_karya: p.judul_karya,
    tingkat: p.tingkat,
    jenis_peserta: p.jenis_peserta,
    jenis_kegiatan: p.jenis_kegiatan,
    kategoriLabel: base.kategori_nama ?? p.kategori_lain ?? 'Lainnya',
    isKategoriUtama,
    periodeNama: base.periode_nama,
    departemenNama: base.departemen_nama ?? 'Pengurus Inti',
    pelaporNama: base.pelapor_nama ?? 'Pengurus',
    members: memberRows,
    berkas: berkasRows,
    capaianOptions: capaianList,
    suggestedCapaianId: stage.id_capaian ?? suggestedCapaian?.id_capaian ?? null,
    alreadyHasTeamLeaderBonus: bonusRows.length > 0,
    isSelfInvolved,
  };
}

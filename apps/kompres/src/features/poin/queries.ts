import { getDb } from '@perisai/db';
import type { PointSource } from '@/components/ui/points-ledger-row';
import type { VerificationStatus } from '@/components/ui/status-badge';
import {
  STAGE_SHORT_LABELS,
  type ParticipationStage,
} from '@/features/partisipasi/schema';
import { syncActiveTreatments } from '@/features/monev/evaluator';
import { getMemberTreatmentBanner } from '@/features/monev/queries';
import { cachedQuery } from '@/lib/cache';
import { buildRecentMonthBuckets, epochToWitaMonthKey } from '@/lib/charts';
import { getActivePeriodCached } from '@/lib/master-cache';
import {
  JENIS_POIN_LABELS,
  computeLeaderboardRank,
  mergeAndSortPointsLedger,
  type LedgerEntry,
} from './schema';

export interface CombinedPointsSummary {
  idPeriode: number | null;
  periodeNama: string | null;
  totalPoints: number;
  kegiatanPoints: number;
  pdhPoints: number;
  lombaPoints: number;
  sanksiPoints: number;
  rank: number | null;
  totalRanked: number;
}

interface RawLeaderboardRow {
  id_perisai: string;
  kegiatan: number | bigint;
  pdh: number | bigint;
  lomba: number | bigint;
  sanksi: number | bigint;
}

interface LeaderboardSnapshot {
  rowsByPrn: Map<
    string,
    { kegiatan: number; pdh: number; lomba: number; sanksi: number; total: number }
  >;
  scores: Array<{ id_perisai: string; total: number }>;
}

const LEADERBOARD_CACHE_TTL_MS = 15_000;

async function getLeaderboardSnapshot(idPeriode: number): Promise<LeaderboardSnapshot> {
  await syncActiveTreatments();
  return cachedQuery(`points:leaderboard:${idPeriode}`, LEADERBOARD_CACHE_TTL_MS, async () => {
    const db = getDb();
    // 1 kueri SQL CTE menggantikan 5 kueri terpisah ke Turso
    const rows = await db.$queryRaw<RawLeaderboardRow[]>`
      WITH abs AS (
        SELECT a.id_perisai, COALESCE(SUM(a.poin_didapat), 0) AS pts
        FROM T_Absensi a
        JOIN T_Kegiatan k ON k.id_kegiatan = a.id_kegiatan
        WHERE k.id_periode = ${idPeriode}
        GROUP BY a.id_perisai
      ),
      pdh AS (
        SELECT c.id_perisai, COALESCE(SUM(c.poin_didapat), 0) AS pts
        FROM T_Catatan_PDH c
        JOIN T_Sesi_PDH s ON s.id_sesi_pdh = c.id_sesi_pdh
        WHERE s.id_periode = ${idPeriode} AND s.is_skipped = 0
        GROUP BY c.id_perisai
      ),
      lomba AS (
        SELECT p.id_perisai, COALESCE(SUM(p.poin_didapat), 0) AS pts
        FROM T_Poin_Lomba p
        WHERE p.id_periode = ${idPeriode}
        GROUP BY p.id_perisai
      ),
      sanksi AS (
        SELECT r.id_perisai, COALESCE(SUM(r.poin_sanksi), 0) AS pts
        FROM T_Monev_Rapor r
        WHERE r.id_periode = ${idPeriode} AND r.poin_sanksi < 0
        GROUP BY r.id_perisai
      )
      SELECT
        m.id_perisai,
        COALESCE(abs.pts, 0) AS kegiatan,
        COALESCE(pdh.pts, 0) AS pdh,
        COALESCE(lomba.pts, 0) AS lomba,
        COALESCE(sanksi.pts, 0) AS sanksi
      FROM M_Anggota m
      LEFT JOIN abs ON abs.id_perisai = m.id_perisai
      LEFT JOIN pdh ON pdh.id_perisai = m.id_perisai
      LEFT JOIN lomba ON lomba.id_perisai = m.id_perisai
      LEFT JOIN sanksi ON sanksi.id_perisai = m.id_perisai
      WHERE m.status = 'aktif' AND m.deleted_at IS NULL
    `;

    const rowsByPrn = new Map<
      string,
      { kegiatan: number; pdh: number; lomba: number; sanksi: number; total: number }
    >();
    const scores: Array<{ id_perisai: string; total: number }> = [];

    for (const r of rows) {
      const kegiatan = Number(r.kegiatan);
      const pdh = Number(r.pdh);
      const lomba = Number(r.lomba);
      const sanksi = Number(r.sanksi);
      const total = kegiatan + pdh + lomba + sanksi;
      rowsByPrn.set(r.id_perisai, { kegiatan, pdh, lomba, sanksi, total });
      scores.push({ id_perisai: r.id_perisai, total });
    }

    return { rowsByPrn, scores };
  });
}

/**
 * Satu sumber kebenaran perhitungan total poin periode aktif di Portal Kompres:
 * T_Absensi + T_Catatan_PDH (is_skipped=0) + T_Poin_Lomba + T_Monev_Rapor.poin_sanksi.
 */
export async function getCombinedPointsSummary(
  idPerisai: string,
): Promise<CombinedPointsSummary> {
  const periode = await getActivePeriodCached();

  if (!periode) {
    return {
      idPeriode: null,
      periodeNama: null,
      totalPoints: 0,
      kegiatanPoints: 0,
      pdhPoints: 0,
      lombaPoints: 0,
      sanksiPoints: 0,
      rank: null,
      totalRanked: 0,
    };
  }

  const snapshot = await getLeaderboardSnapshot(periode.id_periode);
  const mine = snapshot.rowsByPrn.get(idPerisai);
  const scores = mine ? snapshot.scores : [...snapshot.scores, { id_perisai: idPerisai, total: 0 }];

  const kegiatanPoints = mine?.kegiatan ?? 0;
  const pdhPoints = mine?.pdh ?? 0;
  const lombaPoints = mine?.lomba ?? 0;
  const sanksiPoints = mine?.sanksi ?? 0;
  const totalPoints = mine?.total ?? 0;

  const { rank, totalRanked } = computeLeaderboardRank(scores, idPerisai);

  return {
    idPeriode: periode.id_periode,
    periodeNama: periode.nama_periode,
    totalPoints,
    kegiatanPoints,
    pdhPoints,
    lombaPoints,
    sanksiPoints,
    rank,
    totalRanked,
  };
}

interface RawAbsensiHistory {
  id_absensi: number | bigint;
  nama_kegiatan: string;
  status: string;
  poin_didapat: number | bigint;
  waktu_mulai: number | bigint | null;
  dicatat_pada: number | bigint;
}

interface RawPdhHistory {
  id_catatan_pdh: number | bigint;
  judul: string;
  status: string;
  catatan: string | null;
  poin_didapat: number | bigint;
  dicatat_pada: number | bigint;
}

interface RawLombaHistory {
  id_poin: number | bigint;
  jenis_poin: string;
  poin_didapat: number | bigint;
  keterangan: string;
  created_at: number | bigint;
  tahap: string;
}

interface RawSanksiHistory {
  id_rapor: number | bigint;
  judul_sesi: string;
  poin_sanksi: number | bigint;
  sanksi_diterapkan_pada: number | bigint | null;
  updated_at: number | bigint;
}

export async function getCombinedPointsHistory(
  idPerisai: string,
  filterSource?: PointSource,
): Promise<LedgerEntry[]> {
  await syncActiveTreatments({ idPerisai });
  const periode = await getActivePeriodCached();
  if (!periode) return [];

  const db = getDb();
  const needKegiatan = !filterSource || filterSource === 'Kegiatan';
  const needPdh = !filterSource || filterSource === 'PDH';
  const needLomba = !filterSource || filterSource === 'Lomba';

  const [absensiRows, pdhRows, lombaRows, sanksiRows] = await Promise.all([
    needKegiatan
      ? db.$queryRaw<RawAbsensiHistory[]>`
          SELECT a.id_absensi, k.nama_kegiatan, a.status, a.poin_didapat, k.waktu_mulai, a.dicatat_pada
          FROM T_Absensi a
          JOIN T_Kegiatan k ON k.id_kegiatan = a.id_kegiatan
          WHERE a.id_perisai = ${idPerisai} AND k.id_periode = ${periode.id_periode}
          ORDER BY a.dicatat_pada DESC
          LIMIT 100
        `
      : Promise.resolve([]),
    needPdh
      ? db.$queryRaw<RawPdhHistory[]>`
          SELECT c.id_catatan_pdh, s.judul, c.status, c.catatan, c.poin_didapat, c.dicatat_pada
          FROM T_Catatan_PDH c
          JOIN T_Sesi_PDH s ON s.id_sesi_pdh = c.id_sesi_pdh
          WHERE c.id_perisai = ${idPerisai} AND s.id_periode = ${periode.id_periode} AND s.is_skipped = 0
          ORDER BY c.dicatat_pada DESC
          LIMIT 100
        `
      : Promise.resolve([]),
    needLomba
      ? db.$queryRaw<RawLombaHistory[]>`
          SELECT p.id_poin, p.jenis_poin, p.poin_didapat, p.keterangan, p.created_at, t.tahap
          FROM T_Poin_Lomba p
          JOIN T_Partisipasi_Tahap t ON t.id_tahap = p.id_tahap
          WHERE p.id_perisai = ${idPerisai} AND p.id_periode = ${periode.id_periode}
          ORDER BY p.created_at DESC
          LIMIT 100
        `
      : Promise.resolve([]),
    needLomba
      ? db.$queryRaw<RawSanksiHistory[]>`
          SELECT r.id_rapor, s.judul AS judul_sesi, r.poin_sanksi, r.sanksi_diterapkan_pada, r.updated_at
          FROM T_Monev_Rapor r
          JOIN T_Monev_Sesi s ON s.id_sesi = r.id_sesi
          WHERE r.id_perisai = ${idPerisai}
            AND r.id_periode = ${periode.id_periode}
            AND r.poin_sanksi < 0
          ORDER BY COALESCE(r.sanksi_diterapkan_pada, r.updated_at) DESC
          LIMIT 50
        `
      : Promise.resolve([]),
  ]);

  const entries: LedgerEntry[] = [];

  for (const row of absensiRows) {
    entries.push({
      id: `abs-${Number(row.id_absensi)}`,
      source: 'Kegiatan',
      description: row.nama_kegiatan,
      detail: `Status kehadiran: ${row.status}`,
      points: Number(row.poin_didapat),
      timestamp: Number(row.waktu_mulai || row.dicatat_pada),
    });
  }

  for (const row of pdhRows) {
    entries.push({
      id: `pdh-${Number(row.id_catatan_pdh)}`,
      source: 'PDH',
      description: row.judul,
      detail: row.catatan ? `${row.status} — ${row.catatan}` : `Status PDH: ${row.status}`,
      points: Number(row.poin_didapat),
      timestamp: Number(row.dicatat_pada),
    });
  }

  for (const row of lombaRows) {
    const stageKey = row.tahap as ParticipationStage;
    const jenisLabel = JENIS_POIN_LABELS[row.jenis_poin] ?? row.jenis_poin;
    entries.push({
      id: `lomba-${Number(row.id_poin)}`,
      source: 'Lomba',
      description: row.keterangan,
      detail: `${jenisLabel} (${STAGE_SHORT_LABELS[stageKey] ?? row.tahap})`,
      points: Number(row.poin_didapat),
      timestamp: Number(row.created_at),
    });
  }

  for (const row of sanksiRows) {
    entries.push({
      id: `sanksi-monev-${Number(row.id_rapor)}`,
      source: 'Lomba',
      description: `Sanksi Treatment H+14 (${row.judul_sesi})`,
      detail: 'Belum melaporkan lomba baru hingga akhir masa Treatment',
      points: Number(row.poin_sanksi),
      timestamp: Number(row.sanksi_diterapkan_pada ?? row.updated_at),
    });
  }

  return mergeAndSortPointsLedger(entries, filterSource);
}

export interface MonthlyPointsDatum {
  key: string;
  label: string;
  lomba: number;
  lainnya: number;
}

/**
 * Mengelompokkan riwayat poin ke 6 bulan terakhir (WITA) tanpa kueri DB tambahan.
 */
export function aggregateMonthlyPointsTrend(
  entries: readonly LedgerEntry[],
  asOfEpoch: number,
): MonthlyPointsDatum[] {
  const buckets = buildRecentMonthBuckets(asOfEpoch, 6);
  const byKey = new Map(
    buckets.map((b) => [b.key, { key: b.key, label: b.label, lomba: 0, lainnya: 0 }]),
  );

  for (const entry of entries) {
    if (entry.points <= 0) continue;
    const key = epochToWitaMonthKey(entry.timestamp);
    const slot = byKey.get(key);
    if (!slot) continue;
    if (entry.source === 'Lomba') {
      slot.lomba += entry.points;
    } else {
      slot.lainnya += entry.points;
    }
  }

  return buckets.map((b) => byKey.get(b.key)!);
}

interface RawFeaturedStageRow {
  id_partisipasi: number | bigint;
  judul_kompetisi: string;
  tingkat: string;
  kategori_label: string | null;
  tahap: string;
  status_verifikasi: string;
  label_peringkat: string | null;
}

interface RawUpcomingOppRow {
  id_kompetisi: number | bigint;
  slug: string;
  nama_kompetisi: string;
  penyelenggara: string;
  tingkat: string;
  kategori_label: string;
  deadline_pendaftaran: number | bigint | null;
}

interface RawMonthlyPointEvent {
  src: string;
  pts: number | bigint;
  ts: number | bigint;
}

export async function getHomeDashboardData(idPerisai: string) {
  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  const buckets = buildRecentMonthBuckets(nowEpoch, 6);
  const earliestEpoch = buckets[0]?.startEpoch ?? nowEpoch - 180 * 86_400;
  const periode = await getActivePeriodCached();
  const activePeriodeId = periode?.id_periode ?? -1;

  const [pointsSummary, featuredRows, upcomingOpps, unreadRows, recentPointEvents, treatmentBanner] =
    await Promise.all([
      getCombinedPointsSummary(idPerisai),
      db.$queryRaw<RawFeaturedStageRow[]>`
      WITH latest AS (
        SELECT p.id_partisipasi, p.judul_kompetisi, p.tingkat,
               COALESCE(k.nama_kategori, p.kategori_lain, 'Lainnya') AS kategori_label
        FROM T_Partisipasi_Lomba p
        LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = p.id_kategori
        WHERE p.id_pelapor = ${idPerisai}
           OR EXISTS (
             SELECT 1 FROM T_Partisipasi_Anggota pa
             WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${idPerisai}
           )
        ORDER BY p.updated_at DESC, p.id_partisipasi DESC
        LIMIT 1
      )
      SELECT l.id_partisipasi, l.judul_kompetisi, l.tingkat, l.kategori_label,
             t.tahap, t.status_verifikasi, t.label_peringkat
      FROM latest l
      JOIN T_Partisipasi_Tahap t ON t.id_partisipasi = l.id_partisipasi
    `,
      db.$queryRaw<RawUpcomingOppRow[]>`
      SELECT c.id_kompetisi, c.slug, c.nama_kompetisi, c.penyelenggara, c.tingkat,
             COALESCE(k.nama_kategori, c.kategori) AS kategori_label,
             c.deadline_pendaftaran
      FROM T_Kompetisi c
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = c.id_kategori
      WHERE c.status = 'published' AND c.deadline_pendaftaran >= ${nowEpoch}
      ORDER BY c.deadline_pendaftaran ASC
      LIMIT 4
    `,
      db.$queryRaw<Array<{ cnt: number | bigint }>>`
      SELECT COUNT(*) AS cnt
      FROM T_Notifikasi
      WHERE id_perisai = ${idPerisai} AND kanal = 'portal' AND dibaca_pada IS NULL
    `,
      activePeriodeId > 0
        ? db.$queryRaw<RawMonthlyPointEvent[]>`
            SELECT 'lomba' AS src, p.poin_didapat AS pts, p.created_at AS ts
            FROM T_Poin_Lomba p
            WHERE p.id_perisai = ${idPerisai} AND p.id_periode = ${activePeriodeId} AND p.created_at >= ${earliestEpoch}
            UNION ALL
            SELECT 'lainnya' AS src, a.poin_didapat AS pts, COALESCE(k.waktu_mulai, a.dicatat_pada) AS ts
            FROM T_Absensi a
            JOIN T_Kegiatan k ON k.id_kegiatan = a.id_kegiatan
            WHERE a.id_perisai = ${idPerisai} AND k.id_periode = ${activePeriodeId} AND COALESCE(k.waktu_mulai, a.dicatat_pada) >= ${earliestEpoch}
            UNION ALL
            SELECT 'lainnya' AS src, c.poin_didapat AS pts, c.dicatat_pada AS ts
            FROM T_Catatan_PDH c
            JOIN T_Sesi_PDH s ON s.id_sesi_pdh = c.id_sesi_pdh
            WHERE c.id_perisai = ${idPerisai} AND s.id_periode = ${activePeriodeId} AND s.is_skipped = 0 AND c.dicatat_pada >= ${earliestEpoch}
          `
        : Promise.resolve([]),
      getMemberTreatmentBanner(idPerisai),
    ]);

  const trendMap = new Map(
    buckets.map((b) => [b.key, { key: b.key, label: b.label, primary: 0, secondary: 0 }]),
  );
  for (const ev of recentPointEvents) {
    const pts = Number(ev.pts);
    if (pts <= 0) continue;
    const slot = trendMap.get(epochToWitaMonthKey(Number(ev.ts)));
    if (!slot) continue;
    if (ev.src === 'lomba') {
      slot.primary += pts;
    } else {
      slot.secondary += pts;
    }
  }
  const monthlyPointsTrend = buckets.map((b) => trendMap.get(b.key)!);

  const firstFeatured = featuredRows[0];
  const featuredCompetition = firstFeatured
    ? {
        id_partisipasi: Number(firstFeatured.id_partisipasi),
        judul_kompetisi: firstFeatured.judul_kompetisi,
        tingkat: firstFeatured.tingkat,
        kategoriLabel: firstFeatured.kategori_label ?? 'Lainnya',
        stages: featuredRows.map((s) => ({
          tahap: s.tahap as ParticipationStage,
          status_verifikasi: s.status_verifikasi as VerificationStatus,
          label_peringkat: s.label_peringkat,
        })),
      }
    : null;

  return {
    asOfEpoch: nowEpoch,
    pointsSummary,
    monthlyPointsTrend,
    featuredCompetition,
    treatmentBanner,
    unreadNotifications: Number(unreadRows[0]?.cnt ?? 0),
    upcomingOpportunities: upcomingOpps.map((o) => ({
      id_kompetisi: Number(o.id_kompetisi),
      slug: o.slug,
      nama_kompetisi: o.nama_kompetisi,
      penyelenggara: o.penyelenggara,
      tingkat: o.tingkat,
      kategori: o.kategori_label,
      deadline_pendaftaran: o.deadline_pendaftaran !== null ? Number(o.deadline_pendaftaran) : null,
    })),
  };
}

interface RawProfileRow {
  id_perisai: string;
  nama_lengkap: string;
  nim: string;
  email: string;
  angkatan: number | bigint;
  gen: number | bigint;
  prodi: string | null;
  fakultas: string | null;
  departemen: string | null;
  jabatan: string | null;
}

interface RawProfileParticipationRow {
  id_partisipasi: number | bigint;
  judul_kompetisi: string;
  penyelenggara: string | null;
  tingkat: string;
  kategori_label: string;
  latest_tahap: string | null;
  latest_status: string | null;
}

interface RawProfileCertRow {
  id_berkas: number | bigint;
  id_partisipasi: number | bigint;
  judul_kompetisi: string;
  tingkat: string;
  label_peringkat: string | null;
  tanggal: string;
  id_media: string;
  nama_berkas: string;
  url: string;
  ukuran_byte: number | bigint;
}

export async function getMemberProfileData(idPerisai: string) {
  const db = getDb();
  const periode = await getActivePeriodCached();
  const activePeriodeId = periode?.id_periode ?? -1;

  // 3 kueri SQL JOIN paralel (1 RTT total) menggantikan 10+ kueri nested Prisma
  const [profileRows, participationRows, certRows] = await Promise.all([
    db.$queryRaw<RawProfileRow[]>`
      SELECT
        m.id_perisai,
        m.nama_lengkap,
        m.nim,
        m.email,
        m.angkatan,
        m.gen,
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
    `,
    db.$queryRaw<RawProfileParticipationRow[]>`
      SELECT
        p.id_partisipasi,
        p.judul_kompetisi,
        p.penyelenggara,
        p.tingkat,
        COALESCE(k.nama_kategori, p.kategori_lain, 'Lainnya') AS kategori_label,
        (SELECT t.tahap FROM T_Partisipasi_Tahap t
         WHERE t.id_partisipasi = p.id_partisipasi
         ORDER BY CASE t.tahap WHEN 'pemenang' THEN 3 WHEN 'finalis' THEN 2 ELSE 1 END DESC, t.id_tahap DESC
         LIMIT 1) AS latest_tahap,
        (SELECT t.status_verifikasi FROM T_Partisipasi_Tahap t
         WHERE t.id_partisipasi = p.id_partisipasi
         ORDER BY CASE t.tahap WHEN 'pemenang' THEN 3 WHEN 'finalis' THEN 2 ELSE 1 END DESC, t.id_tahap DESC
         LIMIT 1) AS latest_status
      FROM T_Partisipasi_Lomba p
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = p.id_kategori
      WHERE p.id_pelapor = ${idPerisai}
         OR EXISTS (
           SELECT 1 FROM T_Partisipasi_Anggota pa
           WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${idPerisai}
         )
      ORDER BY p.updated_at DESC, p.id_partisipasi DESC
      LIMIT 10
    `,
    db.$queryRaw<RawProfileCertRow[]>`
      SELECT
        b.id_berkas,
        p.id_partisipasi,
        p.judul_kompetisi,
        p.tingkat,
        t.label_peringkat,
        t.tanggal,
        md.id_media,
        md.nama_berkas,
        md.url,
        md.ukuran_byte
      FROM T_Partisipasi_Berkas b
      JOIN T_Media md ON md.id_media = b.id_media
      JOIN T_Partisipasi_Tahap t ON t.id_tahap = b.id_tahap
      JOIN T_Partisipasi_Lomba p ON p.id_partisipasi = t.id_partisipasi
      WHERE b.jenis_berkas = 'sertifikat'
        AND t.status_verifikasi = 'terverifikasi'
        AND (
          p.id_pelapor = ${idPerisai}
          OR EXISTS (
            SELECT 1 FROM T_Partisipasi_Anggota pa
            WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${idPerisai}
          )
        )
      ORDER BY b.created_at DESC
    `,
  ]);

  const anggota = profileRows[0];
  if (!anggota) return null;

  return {
    id_perisai: anggota.id_perisai,
    nama_lengkap: anggota.nama_lengkap,
    nim: anggota.nim,
    email: anggota.email,
    angkatan: Number(anggota.angkatan),
    gen: Number(anggota.gen),
    prodi: anggota.prodi,
    fakultas: anggota.fakultas,
    periodeNama: periode?.nama_periode ?? null,
    departemen: anggota.departemen,
    jabatan: anggota.jabatan,
    participations: participationRows.map((p) => ({
      id_partisipasi: Number(p.id_partisipasi),
      judul_kompetisi: p.judul_kompetisi,
      penyelenggara: p.penyelenggara,
      tingkat: p.tingkat,
      kategoriLabel: p.kategori_label,
      latestStatus: (p.latest_status as VerificationStatus) ?? 'menunggu',
      latestStage: (p.latest_tahap as ParticipationStage) ?? 'submit',
    })),
    certificates: certRows.map((c) => ({
      id_berkas: Number(c.id_berkas),
      id_partisipasi: Number(c.id_partisipasi),
      judul_kompetisi: c.judul_kompetisi,
      tingkat: c.tingkat,
      peringkat: c.label_peringkat ?? 'Pemenang',
      tanggal: c.tanggal,
      media: {
        id_media: c.id_media,
        nama_berkas: c.nama_berkas,
        url: c.url,
        ukuran_byte: Number(c.ukuran_byte),
      },
    })),
  };
}

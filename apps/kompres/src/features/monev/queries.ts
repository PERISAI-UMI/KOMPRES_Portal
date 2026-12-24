import { getDb } from '@perisai/db';
import { getActivePeriodCached } from '@/lib/master-cache';
import { syncActiveTreatments } from './evaluator';
import {
  computeMonevIndicator,
  evaluateTreatmentOutcome,
  type MonevIndicator,
  type MonevSessionStatus,
  type RaporJenis,
  type TreatmentHasil,
} from './schema';

export interface ActiveTreatmentBannerData {
  id_rapor: number;
  id_sesi: number;
  judul_sesi: string;
  jenis_rapor: RaporJenis;
  jumlah_lomba_awal: number;
  jumlah_lomba_terakhir: number;
  dimulai_pada: number;
  tenggat_treatment: number;
  hasil: TreatmentHasil;
  poin_sanksi: number;
  sisa_hari: number;
  sanksi_diterapkan_pada: number | null;
}

interface RawTreatmentBannerRow {
  id_rapor: number | bigint;
  id_sesi: number | bigint;
  judul_sesi: string;
  jenis_rapor: string;
  jumlah_lomba_awal: number | bigint;
  jumlah_lomba_terakhir: number | bigint;
  dimulai_pada: number | bigint;
  tenggat_treatment: number | bigint;
  hasil: string;
  poin_sanksi: number | bigint;
  sanksi_diterapkan_pada: number | bigint | null;
}

/**
 * Mengambil status Treatment H+14 terbaru milik pengurus pada periode aktif
 * (prioritas: sedang `dalam_treatment`, lalu `gagal_treatment` terakhir).
 */
export async function getMemberTreatmentBanner(
  idPerisai: string,
): Promise<ActiveTreatmentBannerData | null> {
  await syncActiveTreatments({ idPerisai });
  const periode = await getActivePeriodCached();
  if (!periode) return null;

  const db = getDb();
  const rows = await db.$queryRaw<RawTreatmentBannerRow[]>`
    SELECT
      r.id_rapor,
      r.id_sesi,
      s.judul AS judul_sesi,
      r.jenis_rapor,
      r.jumlah_lomba_awal,
      r.jumlah_lomba_terakhir,
      r.dimulai_pada,
      r.tenggat_treatment,
      r.hasil,
      r.poin_sanksi,
      r.sanksi_diterapkan_pada
    FROM T_Monev_Rapor r
    JOIN T_Monev_Sesi s ON s.id_sesi = r.id_sesi
    WHERE r.id_periode = ${periode.id_periode}
      AND r.id_perisai = ${idPerisai}
      AND r.hasil IN ('dalam_treatment', 'gagal_treatment')
    ORDER BY
      CASE r.hasil WHEN 'dalam_treatment' THEN 0 ELSE 1 END ASC,
      r.created_at DESC
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) return null;

  const nowEpoch = Math.floor(Date.now() / 1000);
  const evalResult = evaluateTreatmentOutcome({
    jumlahLombaAwal: Number(row.jumlah_lomba_awal),
    jumlahLombaTerakhir: Number(row.jumlah_lomba_terakhir),
    lombaBaruSelamaTreatment: 0,
    tenggatEpoch: Number(row.tenggat_treatment),
    nowEpoch,
  });

  return {
    id_rapor: Number(row.id_rapor),
    id_sesi: Number(row.id_sesi),
    judul_sesi: row.judul_sesi,
    jenis_rapor: row.jenis_rapor as RaporJenis,
    jumlah_lomba_awal: Number(row.jumlah_lomba_awal),
    jumlah_lomba_terakhir: Number(row.jumlah_lomba_terakhir),
    dimulai_pada: Number(row.dimulai_pada),
    tenggat_treatment: Number(row.tenggat_treatment),
    hasil: row.hasil as TreatmentHasil,
    poin_sanksi: Number(row.poin_sanksi),
    sisa_hari: row.hasil === 'dalam_treatment' ? evalResult.sisaHari : 0,
    sanksi_diterapkan_pada:
      row.sanksi_diterapkan_pada !== null ? Number(row.sanksi_diterapkan_pada) : null,
  };
}

interface RawSessionRow {
  id_sesi: number | bigint;
  id_periode: number | bigint;
  nomor_monev: number | bigint;
  judul: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  tenggat_isi: number | bigint;
  tenggat_treatment_hari: number | bigint;
  batas_merah_maks: number | bigint;
  batas_kuning_maks: number | bigint;
  status: string;
  catatan: string | null;
  created_at: number | bigint;
}

interface RawMemberTeamCompRow {
  id_partisipasi: number | bigint;
  judul_kompetisi: string;
  tingkat: string;
  status_partisipasi: string;
}

interface RawMemberResponseRow {
  id_respons: number | bigint;
  id_sesi: number | bigint;
  judul_sesi: string;
  nomor_monev: number | bigint;
  jumlah_lomba_sistem: number | bigint;
  indikator: string;
  kendala: string | null;
  rencana_berikutnya: string | null;
  butuh_pendampingan: number | bigint;
  catatan_umum: string | null;
  dikirim_pada: number | bigint;
}

export async function getMemberMonevPageData(idPerisai: string) {
  await syncActiveTreatments({ idPerisai });
  const periode = await getActivePeriodCached();
  if (!periode) {
    return {
      periodeNama: null,
      jumlahLombaPeriodeIni: 0,
      indikatorSaatIni: 'merah' as MonevIndicator,
      openSession: null,
      existingOpenResponse: null,
      treatmentBanner: null,
      teamParticipations: [],
      history: [],
    };
  }

  const db = getDb();
  const [countRows, openSessions, teamRows, responseRows, treatmentBanner] = await Promise.all([
    db.$queryRaw<Array<{ cnt: number | bigint }>>`
      SELECT COUNT(DISTINCT p.id_partisipasi) AS cnt
      FROM T_Partisipasi_Lomba p
      WHERE p.id_periode = ${periode.id_periode}
        AND p.status_partisipasi <> 'mundur'
        AND (
          p.id_pelapor = ${idPerisai}
          OR EXISTS (
            SELECT 1 FROM T_Partisipasi_Anggota pa
            WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${idPerisai}
          )
        )
    `,
    db.$queryRaw<RawSessionRow[]>`
      SELECT
        id_sesi, id_periode, nomor_monev, judul, tanggal_mulai, tanggal_selesai,
        tenggat_isi, tenggat_treatment_hari, batas_merah_maks, batas_kuning_maks,
        status, catatan, created_at
      FROM T_Monev_Sesi
      WHERE id_periode = ${periode.id_periode} AND status = 'dibuka'
      ORDER BY nomor_monev DESC
      LIMIT 1
    `,
    db.$queryRaw<RawMemberTeamCompRow[]>`
      SELECT p.id_partisipasi, p.judul_kompetisi, p.tingkat, p.status_partisipasi
      FROM T_Partisipasi_Lomba p
      WHERE p.id_periode = ${periode.id_periode}
        AND p.jenis_peserta = 'tim'
        AND p.status_partisipasi <> 'mundur'
        AND (
          p.id_pelapor = ${idPerisai}
          OR EXISTS (
            SELECT 1 FROM T_Partisipasi_Anggota pa
            WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${idPerisai}
          )
        )
      ORDER BY p.created_at DESC
    `,
    db.$queryRaw<RawMemberResponseRow[]>`
      SELECT
        r.id_respons,
        r.id_sesi,
        s.judul AS judul_sesi,
        s.nomor_monev,
        r.jumlah_lomba_sistem,
        r.indikator,
        r.kendala,
        r.rencana_berikutnya,
        r.butuh_pendampingan,
        r.catatan_umum,
        r.dikirim_pada
      FROM T_Monev_Respons r
      JOIN T_Monev_Sesi s ON s.id_sesi = r.id_sesi
      WHERE r.id_perisai = ${idPerisai} AND s.id_periode = ${periode.id_periode}
      ORDER BY s.nomor_monev DESC, r.dikirim_pada DESC
    `,
    getMemberTreatmentBanner(idPerisai),
  ]);

  const jumlahLombaPeriodeIni = Number(countRows[0]?.cnt ?? 0);
  const openRaw = openSessions[0] ?? null;
  const openSession = openRaw
    ? {
        id_sesi: Number(openRaw.id_sesi),
        nomor_monev: Number(openRaw.nomor_monev),
        judul: openRaw.judul,
        tanggal_mulai: openRaw.tanggal_mulai,
        tanggal_selesai: openRaw.tanggal_selesai,
        tenggat_isi: Number(openRaw.tenggat_isi),
        tenggat_treatment_hari: Number(openRaw.tenggat_treatment_hari),
        batas_merah_maks: Number(openRaw.batas_merah_maks),
        batas_kuning_maks: Number(openRaw.batas_kuning_maks),
        status: openRaw.status as MonevSessionStatus,
        catatan: openRaw.catatan,
      }
    : null;

  const indikatorSaatIni = computeMonevIndicator(
    jumlahLombaPeriodeIni,
    openSession?.batas_merah_maks,
    openSession?.batas_kuning_maks,
  );

  const history = responseRows.map((r) => ({
    id_respons: Number(r.id_respons),
    id_sesi: Number(r.id_sesi),
    judul_sesi: r.judul_sesi,
    nomor_monev: Number(r.nomor_monev),
    jumlah_lomba_sistem: Number(r.jumlah_lomba_sistem),
    indikator: r.indikator as MonevIndicator,
    kendala: r.kendala ?? '',
    rencana_berikutnya: r.rencana_berikutnya ?? '',
    butuh_pendampingan: Number(r.butuh_pendampingan) === 1,
    catatan_umum: r.catatan_umum ?? '',
    dikirim_pada: Number(r.dikirim_pada),
  }));

  const existingOpenResponse = openSession
    ? (history.find((h) => h.id_sesi === openSession.id_sesi) ?? null)
    : null;

  return {
    periodeNama: periode.nama_periode,
    jumlahLombaPeriodeIni,
    indikatorSaatIni,
    openSession,
    existingOpenResponse,
    treatmentBanner,
    teamParticipations: teamRows.map((t) => ({
      id_partisipasi: Number(t.id_partisipasi),
      judul_kompetisi: t.judul_kompetisi,
      tingkat: t.tingkat,
      status_partisipasi: t.status_partisipasi,
    })),
    history,
  };
}

interface RawAdminSessionRow extends RawSessionRow {
  jumlah_respons: number | bigint;
  jumlah_merah: number | bigint;
  jumlah_kuning: number | bigint;
  jumlah_hijau: number | bigint;
  jumlah_rapor: number | bigint;
}

interface RawAdminMemberStatusRow {
  id_perisai: string;
  nama_lengkap: string;
  departemen: string | null;
  jumlah_lomba: number | bigint;
  id_respons: number | bigint | null;
  indikator_respons: string | null;
  kendala: string | null;
  rencana_berikutnya: string | null;
  butuh_pendampingan: number | bigint | null;
  dikirim_pada: number | bigint | null;
  jumlah_catatan_sensitif: number | bigint;
}

export async function getAdminMonevDashboardData(selectedSessionId?: number) {
  await syncActiveTreatments();
  const periode = await getActivePeriodCached();
  if (!periode) {
    return {
      periodeNama: null,
      sessions: [],
      selectedSession: null,
      summary: {
        totalPengurus: 0,
        sudahIsi: 0,
        belumIsi: 0,
        merah: 0,
        kuning: 0,
        hijau: 0,
      },
      members: [],
    };
  }

  const db = getDb();
  const sessionRows = await db.$queryRaw<RawAdminSessionRow[]>`
    SELECT
      s.id_sesi,
      s.id_periode,
      s.nomor_monev,
      s.judul,
      s.tanggal_mulai,
      s.tanggal_selesai,
      s.tenggat_isi,
      s.tenggat_treatment_hari,
      s.batas_merah_maks,
      s.batas_kuning_maks,
      s.status,
      s.catatan,
      s.created_at,
      (SELECT COUNT(*) FROM T_Monev_Respons r WHERE r.id_sesi = s.id_sesi) AS jumlah_respons,
      (SELECT COUNT(*) FROM T_Monev_Respons r WHERE r.id_sesi = s.id_sesi AND r.indikator = 'merah') AS jumlah_merah,
      (SELECT COUNT(*) FROM T_Monev_Respons r WHERE r.id_sesi = s.id_sesi AND r.indikator = 'kuning') AS jumlah_kuning,
      (SELECT COUNT(*) FROM T_Monev_Respons r WHERE r.id_sesi = s.id_sesi AND r.indikator = 'hijau') AS jumlah_hijau,
      (SELECT COUNT(*) FROM T_Monev_Rapor rp WHERE rp.id_sesi = s.id_sesi) AS jumlah_rapor
    FROM T_Monev_Sesi s
    WHERE s.id_periode = ${periode.id_periode}
    ORDER BY s.nomor_monev DESC
  `;

  const sessions = sessionRows.map((s) => ({
    id_sesi: Number(s.id_sesi),
    nomor_monev: Number(s.nomor_monev),
    judul: s.judul,
    tanggal_mulai: s.tanggal_mulai,
    tanggal_selesai: s.tanggal_selesai,
    tenggat_isi: Number(s.tenggat_isi),
    tenggat_treatment_hari: Number(s.tenggat_treatment_hari),
    batas_merah_maks: Number(s.batas_merah_maks),
    batas_kuning_maks: Number(s.batas_kuning_maks),
    status: s.status as MonevSessionStatus,
    catatan: s.catatan,
    jumlah_respons: Number(s.jumlah_respons),
    jumlah_merah: Number(s.jumlah_merah),
    jumlah_kuning: Number(s.jumlah_kuning),
    jumlah_hijau: Number(s.jumlah_hijau),
    jumlah_rapor: Number(s.jumlah_rapor),
  }));

  const selectedSession =
    (selectedSessionId ? sessions.find((s) => s.id_sesi === selectedSessionId) : null) ??
    sessions.find((s) => s.status === 'dibuka') ??
    sessions[0] ??
    null;

  const activeSessionId = selectedSession?.id_sesi ?? -1;

  const memberRows = await db.$queryRaw<RawAdminMemberStatusRow[]>`
    SELECT
      m.id_perisai,
      m.nama_lengkap,
      (
        SELECT d.nama_departemen
        FROM T_Kepengurusan kp
        JOIN M_Departemen d ON d.id_departemen = kp.id_departemen
        WHERE kp.id_perisai = m.id_perisai
          AND kp.id_periode = ${periode.id_periode}
          AND kp.status = 'aktif'
        LIMIT 1
      ) AS departemen,
      (
        SELECT COUNT(DISTINCT p.id_partisipasi)
        FROM T_Partisipasi_Lomba p
        WHERE p.id_periode = ${periode.id_periode}
          AND p.status_partisipasi <> 'mundur'
          AND (
            p.id_pelapor = m.id_perisai
            OR EXISTS (
              SELECT 1 FROM T_Partisipasi_Anggota pa
              WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = m.id_perisai
            )
          )
      ) AS jumlah_lomba,
      r.id_respons,
      r.indikator AS indikator_respons,
      r.kendala,
      r.rencana_berikutnya,
      r.butuh_pendampingan,
      r.dikirim_pada,
      (
        SELECT COUNT(*) FROM T_Monev_Catatan_Tim ct WHERE ct.id_respons = r.id_respons
      ) AS jumlah_catatan_sensitif
    FROM M_Anggota m
    LEFT JOIN T_Monev_Respons r
      ON r.id_perisai = m.id_perisai AND r.id_sesi = ${activeSessionId}
    WHERE m.status = 'aktif' AND m.deleted_at IS NULL
    ORDER BY
      CASE WHEN r.id_respons IS NULL THEN 0 ELSE 1 END ASC,
      jumlah_lomba ASC,
      m.nama_lengkap ASC
  `;

  let sudahIsi = 0;
  let merah = 0;
  let kuning = 0;
  let hijau = 0;

  const members = memberRows.map((row) => {
    const jumlahLomba = Number(row.jumlah_lomba);
    const indikator =
      (row.indikator_respons as MonevIndicator | null) ??
      computeMonevIndicator(
        jumlahLomba,
        selectedSession?.batas_merah_maks,
        selectedSession?.batas_kuning_maks,
      );

    if (row.id_respons !== null) sudahIsi++;
    if (indikator === 'merah') merah++;
    else if (indikator === 'kuning') kuning++;
    else hijau++;

    return {
      id_perisai: row.id_perisai,
      nama_lengkap: row.nama_lengkap,
      departemen: row.departemen ?? 'Pengurus',
      jumlah_lomba: jumlahLomba,
      indikator,
      id_respons: row.id_respons !== null ? Number(row.id_respons) : null,
      kendala: row.kendala,
      rencana_berikutnya: row.rencana_berikutnya,
      butuh_pendampingan: Number(row.butuh_pendampingan ?? 0) === 1,
      dikirim_pada: row.dikirim_pada !== null ? Number(row.dikirim_pada) : null,
      has_sensitive_note: Number(row.jumlah_catatan_sensitif) > 0,
    };
  });

  return {
    periodeNama: periode.nama_periode,
    sessions,
    selectedSession,
    summary: {
      totalPengurus: members.length,
      sudahIsi,
      belumIsi: Math.max(0, members.length - sudahIsi),
      merah,
      kuning,
      hijau,
    },
    members,
  };
}

interface RawAdminRaporRow {
  id_rapor: number | bigint;
  id_sesi: number | bigint;
  nomor_monev: number | bigint;
  judul_sesi: string;
  id_perisai: string;
  nama_lengkap: string;
  departemen: string | null;
  jenis_rapor: string;
  jumlah_lomba_awal: number | bigint;
  jumlah_lomba_terakhir: number | bigint;
  dimulai_pada: number | bigint;
  tenggat_treatment: number | bigint;
  hasil: string;
  poin_sanksi: number | bigint;
  sanksi_diterapkan_pada: number | bigint | null;
  diselesaikan_pada: number | bigint | null;
  catatan: string | null;
}

export async function getAdminRaporMerahData(filterHasil?: TreatmentHasil) {
  await syncActiveTreatments({ force: true });
  const periode = await getActivePeriodCached();
  if (!periode) {
    return {
      periodeNama: null,
      sessions: [],
      counts: { dalam_treatment: 0, lulus_treatment: 0, gagal_treatment: 0, totalSanksi: 0 },
      items: [],
    };
  }

  const db = getDb();
  const [sessionsRaw, raporRows] = await Promise.all([
    db.$queryRaw<Array<{ id_sesi: number | bigint; nomor_monev: number | bigint; judul: string; status: string }>>`
      SELECT id_sesi, nomor_monev, judul, status
      FROM T_Monev_Sesi
      WHERE id_periode = ${periode.id_periode}
      ORDER BY nomor_monev DESC
    `,
    db.$queryRaw<RawAdminRaporRow[]>`
      SELECT
        r.id_rapor,
        r.id_sesi,
        s.nomor_monev,
        s.judul AS judul_sesi,
        r.id_perisai,
        m.nama_lengkap,
        (
          SELECT d.nama_departemen
          FROM T_Kepengurusan kp
          JOIN M_Departemen d ON d.id_departemen = kp.id_departemen
          WHERE kp.id_perisai = r.id_perisai
            AND kp.id_periode = ${periode.id_periode}
            AND kp.status = 'aktif'
          LIMIT 1
        ) AS departemen,
        r.jenis_rapor,
        r.jumlah_lomba_awal,
        r.jumlah_lomba_terakhir,
        r.dimulai_pada,
        r.tenggat_treatment,
        r.hasil,
        r.poin_sanksi,
        r.sanksi_diterapkan_pada,
        r.diselesaikan_pada,
        r.catatan
      FROM T_Monev_Rapor r
      JOIN T_Monev_Sesi s ON s.id_sesi = r.id_sesi
      JOIN M_Anggota m ON m.id_perisai = r.id_perisai
      WHERE r.id_periode = ${periode.id_periode}
      ORDER BY
        CASE r.hasil
          WHEN 'dalam_treatment' THEN 0
          WHEN 'gagal_treatment' THEN 1
          ELSE 2
        END ASC,
        r.tenggat_treatment ASC
    `,
  ]);

  const nowEpoch = Math.floor(Date.now() / 1000);
  const counts = {
    dalam_treatment: 0,
    lulus_treatment: 0,
    gagal_treatment: 0,
    totalSanksi: 0,
  };

  const allItems = raporRows.map((row) => {
    const hasil = row.hasil as TreatmentHasil;
    const poinSanksi = Number(row.poin_sanksi);
    if (hasil === 'dalam_treatment') counts.dalam_treatment++;
    else if (hasil === 'lulus_treatment') counts.lulus_treatment++;
    else counts.gagal_treatment++;
    counts.totalSanksi += poinSanksi;

    const evalOut = evaluateTreatmentOutcome({
      jumlahLombaAwal: Number(row.jumlah_lomba_awal),
      jumlahLombaTerakhir: Number(row.jumlah_lomba_terakhir),
      lombaBaruSelamaTreatment: 0,
      tenggatEpoch: Number(row.tenggat_treatment),
      nowEpoch,
    });

    return {
      id_rapor: Number(row.id_rapor),
      id_sesi: Number(row.id_sesi),
      nomor_monev: Number(row.nomor_monev),
      judul_sesi: row.judul_sesi,
      id_perisai: row.id_perisai,
      nama_lengkap: row.nama_lengkap,
      departemen: row.departemen ?? 'Pengurus',
      jenis_rapor: row.jenis_rapor as RaporJenis,
      jumlah_lomba_awal: Number(row.jumlah_lomba_awal),
      jumlah_lomba_terakhir: Number(row.jumlah_lomba_terakhir),
      dimulai_pada: Number(row.dimulai_pada),
      tenggat_treatment: Number(row.tenggat_treatment),
      sisa_hari: hasil === 'dalam_treatment' ? evalOut.sisaHari : 0,
      hasil,
      poin_sanksi: poinSanksi,
      sanksi_diterapkan_pada:
        row.sanksi_diterapkan_pada !== null ? Number(row.sanksi_diterapkan_pada) : null,
      diselesaikan_pada: row.diselesaikan_pada !== null ? Number(row.diselesaikan_pada) : null,
      catatan: row.catatan ?? '',
    };
  });

  const items = filterHasil ? allItems.filter((item) => item.hasil === filterHasil) : allItems;

  return {
    periodeNama: periode.nama_periode,
    sessions: sessionsRaw.map((s) => ({
      id_sesi: Number(s.id_sesi),
      nomor_monev: Number(s.nomor_monev),
      judul: s.judul,
      status: s.status as MonevSessionStatus,
    })),
    counts,
    items,
  };
}

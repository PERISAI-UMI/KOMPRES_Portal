import {
  asc,
  desc,
  getDb,
  inArray,
  M_Mentor,
  sql,
  T_Sesi_Pendampingan,
  T_Tugas_Pendampingan,
} from '@perisai/db';
import {
  getActivePeriodCached,
  listActiveCategoriesCached,
  listActiveMembersCached,
} from '@/lib/master-cache';
import type {
  MentorTipe,
  PendampinganJenis,
  PendampinganStatus,
  SesiMode,
  SesiStatus,
  TugasStatus,
} from './schema';

export interface MentoringTaskItem {
  id_tugas: number;
  id_sesi_pendampingan: number;
  judul_tugas: string;
  deskripsi: string;
  tenggat: string;
  status: TugasStatus;
  link_hasil: string;
}

export interface MentoringSessionItem {
  id_sesi_pendampingan: number;
  id_pendampingan: number;
  pertemuan_ke: number;
  tanggal_waktu: number;
  mode: SesiMode;
  lokasi_atau_tautan: string;
  ringkasan: string;
  status: SesiStatus;
  tasks: MentoringTaskItem[];
}

export interface MentoringRequestItem {
  id_pendampingan: number;
  id_pengaju: string;
  nama_pengaju: string;
  jenis: PendampinganJenis;
  judul_lomba: string;
  kategori_label: string;
  target_submit: string;
  melewati_batas_h14: boolean;
  link_draft_karya: string;
  catatan_pengaju: string;
  status: PendampinganStatus;
  catatan_kompres: string;
  id_mentor: number | null;
  nama_mentor: string | null;
  bidang_mentor: string | null;
  created_at: number;
  sessions: MentoringSessionItem[];
}

export interface MentorDirectoryItem {
  id_mentor: number;
  id_perisai: string;
  nama_mentor: string;
  tipe: MentorTipe;
  bidang_keahlian: string;
  instansi_atau_gen: string;
  email: string;
  no_wa: string;
  is_active: boolean;
  catatan: string;
}

interface RawRequestRow {
  id_pendampingan: number | bigint;
  id_pengaju: string;
  nama_pengaju: string;
  jenis: string;
  judul_lomba: string;
  kategori_label: string;
  target_submit: string;
  melewati_batas_h14: number | bigint;
  link_draft_karya: string | null;
  catatan_pengaju: string | null;
  status: string;
  catatan_kompres: string | null;
  id_mentor: number | bigint | null;
  nama_mentor: string | null;
  bidang_mentor: string | null;
  created_at: number | bigint;
}

interface RawSessionRow {
  id_sesi_pendampingan: number | bigint;
  id_pendampingan: number | bigint;
  pertemuan_ke: number | bigint;
  tanggal_waktu: number | bigint;
  mode: string;
  lokasi_atau_tautan: string | null;
  ringkasan: string | null;
  status: string;
}

interface RawTaskRow {
  id_tugas: number | bigint;
  id_sesi_pendampingan: number | bigint;
  judul_tugas: string;
  deskripsi: string | null;
  tenggat: string;
  status: string;
  link_hasil: string | null;
}

async function attachSessionsAndTasks(
  reqRows: RawRequestRow[],
): Promise<MentoringRequestItem[]> {
  if (reqRows.length === 0) return [];
  const db = getDb();
  const ids = reqRows.map((r) => Number(r.id_pendampingan));

  const sessionsRaw = await db
    .select()
    .from(T_Sesi_Pendampingan)
    .where(inArray(T_Sesi_Pendampingan.id_pendampingan, ids))
    .orderBy(asc(T_Sesi_Pendampingan.pertemuan_ke), asc(T_Sesi_Pendampingan.tanggal_waktu));

  const sessionIds = sessionsRaw.map((s) => s.id_sesi_pendampingan);
  const tasksRaw =
    sessionIds.length > 0
      ? await db
          .select()
          .from(T_Tugas_Pendampingan)
          .where(inArray(T_Tugas_Pendampingan.id_sesi_pendampingan, sessionIds))
          .orderBy(asc(T_Tugas_Pendampingan.tenggat), asc(T_Tugas_Pendampingan.id_tugas))
      : [];

  const tasksBySession = new Map<number, MentoringTaskItem[]>();
  for (const t of tasksRaw as RawTaskRow[]) {
    const sid = Number(t.id_sesi_pendampingan);
    const list = tasksBySession.get(sid) ?? [];
    list.push({
      id_tugas: Number(t.id_tugas),
      id_sesi_pendampingan: sid,
      judul_tugas: t.judul_tugas,
      deskripsi: t.deskripsi ?? '',
      tenggat: t.tenggat,
      status: t.status as TugasStatus,
      link_hasil: t.link_hasil ?? '',
    });
    tasksBySession.set(sid, list);
  }

  const sessionsByReq = new Map<number, MentoringSessionItem[]>();
  for (const s of sessionsRaw as RawSessionRow[]) {
    const pid = Number(s.id_pendampingan);
    const sid = Number(s.id_sesi_pendampingan);
    const list = sessionsByReq.get(pid) ?? [];
    list.push({
      id_sesi_pendampingan: sid,
      id_pendampingan: pid,
      pertemuan_ke: Number(s.pertemuan_ke),
      tanggal_waktu: Number(s.tanggal_waktu),
      mode: s.mode as SesiMode,
      lokasi_atau_tautan: s.lokasi_atau_tautan ?? '',
      ringkasan: s.ringkasan ?? '',
      status: s.status as SesiStatus,
      tasks: tasksBySession.get(sid) ?? [],
    });
    sessionsByReq.set(pid, list);
  }

  return reqRows.map((r) => {
    const id = Number(r.id_pendampingan);
    return {
      id_pendampingan: id,
      id_pengaju: r.id_pengaju,
      nama_pengaju: r.nama_pengaju,
      jenis: r.jenis as PendampinganJenis,
      judul_lomba: r.judul_lomba,
      kategori_label: r.kategori_label,
      target_submit: r.target_submit,
      melewati_batas_h14: Number(r.melewati_batas_h14) === 1,
      link_draft_karya: r.link_draft_karya ?? '',
      catatan_pengaju: r.catatan_pengaju ?? '',
      status: r.status as PendampinganStatus,
      catatan_kompres: r.catatan_kompres ?? '',
      id_mentor: r.id_mentor !== null ? Number(r.id_mentor) : null,
      nama_mentor: r.nama_mentor,
      bidang_mentor: r.bidang_mentor,
      created_at: Number(r.created_at),
      sessions: sessionsByReq.get(id) ?? [],
    };
  });
}

export async function getMemberMentoringData(idPerisai: string) {
  const [periode, categories] = await Promise.all([
    getActivePeriodCached(),
    listActiveCategoriesCached(),
  ]);

  if (!periode) {
    return {
      periodeNama: null,
      categories,
      myParticipations: [],
      requests: [],
    };
  }

  const db = getDb();
  const [reqRows, partRows] = await Promise.all([
    db.all<RawRequestRow>(sql`
      SELECT
        pd.id_pendampingan,
        pd.id_pengaju,
        a.nama_lengkap AS nama_pengaju,
        pd.jenis,
        pd.judul_lomba,
        COALESCE(k.nama_kategori, 'Umum') AS kategori_label,
        pd.target_submit,
        pd.melewati_batas_h14,
        pd.link_draft_karya,
        pd.catatan_pengaju,
        pd.status,
        pd.catatan_kompres,
        pd.id_mentor,
        mt.nama_mentor,
        mt.bidang_keahlian AS bidang_mentor,
        pd.created_at
      FROM T_Pendampingan pd
      JOIN M_Anggota a ON a.id_perisai = pd.id_pengaju
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = pd.id_kategori
      LEFT JOIN M_Mentor mt ON mt.id_mentor = pd.id_mentor
      WHERE pd.id_periode = ${periode.id_periode} AND pd.id_pengaju = ${idPerisai}
      ORDER BY pd.created_at DESC
    `),
    db.all<{ id_partisipasi: number | bigint; judul_kompetisi: string }>(sql`
      SELECT p.id_partisipasi, p.judul_kompetisi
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
      ORDER BY p.created_at DESC
      LIMIT 20
    `),
  ]);

  const requests = await attachSessionsAndTasks(reqRows);

  return {
    periodeNama: periode.nama_periode,
    categories,
    myParticipations: partRows.map((p) => ({
      id_partisipasi: Number(p.id_partisipasi),
      judul_kompetisi: p.judul_kompetisi,
    })),
    requests,
  };
}

export async function getAdminMentoringData() {
  const [periode, members] = await Promise.all([
    getActivePeriodCached(),
    listActiveMembersCached(),
  ]);

  if (!periode) {
    return {
      periodeNama: null,
      mentors: [] as MentorDirectoryItem[],
      requests: [] as MentoringRequestItem[],
      members,
    };
  }

  const db = getDb();
  const [mentorsRaw, reqRows] = await Promise.all([
    db.select().from(M_Mentor).orderBy(desc(M_Mentor.is_active), asc(M_Mentor.nama_mentor)),
    db.all<RawRequestRow>(sql`
      SELECT
        pd.id_pendampingan,
        pd.id_pengaju,
        a.nama_lengkap AS nama_pengaju,
        pd.jenis,
        pd.judul_lomba,
        COALESCE(k.nama_kategori, 'Umum') AS kategori_label,
        pd.target_submit,
        pd.melewati_batas_h14,
        pd.link_draft_karya,
        pd.catatan_pengaju,
        pd.status,
        pd.catatan_kompres,
        pd.id_mentor,
        mt.nama_mentor,
        mt.bidang_keahlian AS bidang_mentor,
        pd.created_at
      FROM T_Pendampingan pd
      JOIN M_Anggota a ON a.id_perisai = pd.id_pengaju
      LEFT JOIN M_Kategori_Lomba k ON k.id_kategori = pd.id_kategori
      LEFT JOIN M_Mentor mt ON mt.id_mentor = pd.id_mentor
      WHERE pd.id_periode = ${periode.id_periode}
      ORDER BY
        CASE pd.status
          WHEN 'menunggu' THEN 0
          WHEN 'dijadwalkan' THEN 1
          WHEN 'berjalan' THEN 2
          WHEN 'selesai' THEN 3
          ELSE 4
        END ASC,
        pd.created_at DESC
    `),
  ]);

  const requests = await attachSessionsAndTasks(reqRows);
  const mentors: MentorDirectoryItem[] = mentorsRaw.map((m) => ({
    id_mentor: m.id_mentor,
    id_perisai: m.id_perisai ?? '',
    nama_mentor: m.nama_mentor,
    tipe: m.tipe as MentorTipe,
    bidang_keahlian: m.bidang_keahlian,
    instansi_atau_gen: m.instansi_atau_gen ?? '',
    email: m.email ?? '',
    no_wa: m.no_wa ?? '',
    is_active: m.is_active === 1,
    catatan: m.catatan ?? '',
  }));

  return {
    periodeNama: periode.nama_periode,
    mentors,
    requests,
    members,
  };
}

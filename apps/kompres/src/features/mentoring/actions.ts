'use server';

import { revalidatePath } from 'next/cache';
import {
  eq,
  getDb,
  M_Mentor,
  T_Pendampingan,
  T_Sesi_Pendampingan,
  T_Tugas_Pendampingan,
} from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession, hasKompresDocumentAuthority } from '@/lib/auth/session';
import { getActivePeriodCached } from '@/lib/master-cache';
import {
  checkSopH14Warning,
  createMentoringRequestSchema,
  createMentoringSessionSchema,
  createMentoringTaskSchema,
  saveMentorSchema,
  updateMentoringAssignmentSchema,
  updateMentoringTaskSchema,
  witaDateTimeToEpoch,
  type CreateMentoringRequestInput,
  type SaveMentorInput,
} from './schema';

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Pengurus mengajukan permintaan mentor atau pendamping lomba.
 * SOP Kompres F: peringatan jika < 14 hari sebelum target submit (tidak memblokir).
 */
export async function createMentoringRequest(
  rawInput: CreateMentoringRequestInput,
): Promise<ActionResult<{ id_pendampingan: number; isLate: boolean }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (!hasPermission(session.permissions, 'kompres:self:write')) {
    return { ok: false, error: 'Anda tidak memiliki izin mengajukan pendampingan.' };
  }

  const parsed = createMentoringRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Isian permintaan mentor belum valid.',
    };
  }

  const periode = await getActivePeriodCached();
  if (!periode) {
    return { ok: false, error: 'Periode kepengurusan aktif belum tersedia.' };
  }

  const data = parsed.data;
  const nowEpoch = Math.floor(Date.now() / 1000);
  const sopCheck = checkSopH14Warning(data.target_submit, nowEpoch);
  const db = getDb();

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(T_Pendampingan)
      .values({
        id_periode: periode.id_periode,
        id_pengaju: session.idPerisai,
        id_partisipasi: data.id_partisipasi,
        id_kategori: data.id_kategori,
        jenis: data.jenis,
        judul_lomba: data.judul_lomba,
        target_submit: data.target_submit,
        melewati_batas_h14: sopCheck.isLate ? 1 : 0,
        link_draft_karya: data.link_draft_karya || null,
        catatan_pengaju: data.catatan_pengaju,
        status: 'menunggu',
        created_at: nowEpoch,
        updated_at: nowEpoch,
      })
      .returning();
    if (!row) throw new Error('CREATE_FAILED');

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'CREATE_MENTORING_REQUEST',
      entitas: 'pendampingan',
      idEntitas: row.id_pendampingan,
      dataLama: null,
      dataBaru: {
        jenis: row.jenis,
        judul_lomba: row.judul_lomba,
        target_submit: row.target_submit,
        melewati_batas_h14: row.melewati_batas_h14,
      },
    });

    return row;
  });

  revalidatePath('/mentoring');
  revalidatePath('/kompres/mentoring');
  return { ok: true, data: { id_pendampingan: created.id_pendampingan, isLate: sopCheck.isLate } };
}

/**
 * Pengurus (atau Kompres) memperbarui status pengerjaan PR dari sesi mentoring.
 */
export async function updateMentoringTaskProgress(rawInput: {
  id_tugas: number;
  status: 'belum' | 'proses' | 'selesai';
  link_hasil?: string;
}): Promise<ActionResult<{ id_tugas: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasPermission(session.permissions, 'kompres:self:write') &&
    !hasPermission(session.permissions, 'kompres:mentoring:manage')
  ) {
    return { ok: false, error: 'Anda tidak memiliki izin memperbarui tugas pendampingan.' };
  }

  const parsed = updateMentoringTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Data tugas tidak valid.' };
  }

  const db = getDb();
  const [tugasRow] = await db
    .select({
      id_tugas: T_Tugas_Pendampingan.id_tugas,
      link_hasil: T_Tugas_Pendampingan.link_hasil,
      id_pengaju: T_Pendampingan.id_pengaju,
    })
    .from(T_Tugas_Pendampingan)
    .innerJoin(
      T_Sesi_Pendampingan,
      eq(T_Sesi_Pendampingan.id_sesi_pendampingan, T_Tugas_Pendampingan.id_sesi_pendampingan),
    )
    .innerJoin(
      T_Pendampingan,
      eq(T_Pendampingan.id_pendampingan, T_Sesi_Pendampingan.id_pendampingan),
    )
    .where(eq(T_Tugas_Pendampingan.id_tugas, parsed.data.id_tugas))
    .limit(1);

  if (!tugasRow) {
    return { ok: false, error: 'Tugas pendampingan tidak ditemukan.' };
  }

  const isOwner = tugasRow.id_pengaju === session.idPerisai;
  const isManager =
    hasKompresDocumentAuthority(session) &&
    hasPermission(session.permissions, 'kompres:mentoring:manage');

  if (!isOwner && !isManager) {
    return { ok: false, error: 'Anda hanya dapat memperbarui PR pada pendampingan milik Anda.' };
  }

  const nowEpoch = Math.floor(Date.now() / 1000);
  await db
    .update(T_Tugas_Pendampingan)
    .set({
      status: parsed.data.status,
      link_hasil: parsed.data.link_hasil || tugasRow.link_hasil,
      selesai_pada: parsed.data.status === 'selesai' ? nowEpoch : null,
      updated_at: nowEpoch,
    })
    .where(eq(T_Tugas_Pendampingan.id_tugas, tugasRow.id_tugas));

  revalidatePath('/mentoring');
  revalidatePath('/kompres/mentoring');
  return { ok: true, data: { id_tugas: tugasRow.id_tugas } };
}

/**
 * Kompres menambah atau mengubah data mentor di M_Mentor (tanpa akun login portal).
 */
export async function saveMentor(
  rawInput: SaveMentorInput,
): Promise<ActionResult<{ id_mentor: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:mentoring:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mengelola daftar mentor.',
    };
  }

  const parsed = saveMentorSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Data mentor belum valid.' };
  }

  const data = parsed.data;
  const nowEpoch = Math.floor(Date.now() / 1000);
  const db = getDb();

  const saved = await db.transaction(async (tx) => {
    const payload = {
      id_perisai: data.id_perisai || null,
      nama_mentor: data.nama_mentor,
      tipe: data.tipe,
      bidang_keahlian: data.bidang_keahlian,
      instansi_atau_gen: data.instansi_atau_gen || null,
      email: data.email || null,
      no_wa: data.no_wa || null,
      is_active: data.is_active ? 1 : 0,
      catatan: data.catatan || null,
      updated_at: nowEpoch,
    };

    const [row] = data.id_mentor
      ? await tx
          .update(M_Mentor)
          .set(payload)
          .where(eq(M_Mentor.id_mentor, data.id_mentor))
          .returning()
      : await tx
          .insert(M_Mentor)
          .values({
            ...payload,
            dibuat_oleh: session.idPerisai,
            created_at: nowEpoch,
          })
          .returning();
    if (!row) throw new Error('SAVE_MENTOR_FAILED');

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'SAVE_MENTOR',
      entitas: 'mentor',
      idEntitas: row.id_mentor,
      dataLama: null,
      dataBaru: { nama_mentor: row.nama_mentor, tipe: row.tipe, is_active: row.is_active },
    });

    return row;
  });

  revalidatePath('/kompres/mentoring');
  return { ok: true, data: { id_mentor: saved.id_mentor } };
}

/**
 * Kompres menugaskan mentor dan mengubah status permintaan pendampingan.
 */
export async function updateMentoringAssignment(rawInput: {
  id_pendampingan: number;
  id_mentor: number | null;
  status: 'menunggu' | 'dijadwalkan' | 'berjalan' | 'selesai' | 'ditolak';
  catatan_kompres?: string;
}): Promise<ActionResult<{ id_pendampingan: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:mentoring:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat menugaskan mentor.',
    };
  }

  const parsed = updateMentoringAssignmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Data penugasan tidak valid.' };
  }

  const data = parsed.data;
  const db = getDb();
  const [existing] = await db
    .select()
    .from(T_Pendampingan)
    .where(eq(T_Pendampingan.id_pendampingan, data.id_pendampingan))
    .limit(1);
  if (!existing) {
    return { ok: false, error: 'Permintaan pendampingan tidak ditemukan.' };
  }

  const nowEpoch = Math.floor(Date.now() / 1000);
  await db.transaction(async (tx) => {
    await tx
      .update(T_Pendampingan)
      .set({
        id_mentor: data.id_mentor,
        status: data.status,
        catatan_kompres: data.catatan_kompres || null,
        ditangani_oleh: session.idPerisai,
        updated_at: nowEpoch,
      })
      .where(eq(T_Pendampingan.id_pendampingan, existing.id_pendampingan));

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'UPDATE_MENTORING_ASSIGNMENT',
      entitas: 'pendampingan',
      idEntitas: existing.id_pendampingan,
      dataLama: { id_mentor: existing.id_mentor, status: existing.status },
      dataBaru: { id_mentor: data.id_mentor, status: data.status },
    });
  });

  revalidatePath('/kompres/mentoring');
  revalidatePath('/mentoring');
  return { ok: true, data: { id_pendampingan: existing.id_pendampingan } };
}

/**
 * Kompres menambahkan jadwal/ringkasan pertemuan mentoring.
 */
export async function createMentoringSession(rawInput: {
  id_pendampingan: number;
  pertemuan_ke: number;
  tanggal_date: string;
  jam_hm: string;
  mode: 'daring' | 'luring';
  lokasi_atau_tautan?: string;
  ringkasan?: string;
  status?: 'terjadwal' | 'selesai' | 'batal';
}): Promise<ActionResult<{ id_sesi_pendampingan: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:mentoring:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mencatat sesi mentoring.',
    };
  }

  const parsed = createMentoringSessionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Data sesi mentoring tidak valid.' };
  }

  const data = parsed.data;
  const nowEpoch = Math.floor(Date.now() / 1000);
  const waktuEpoch = witaDateTimeToEpoch(data.tanggal_date, data.jam_hm);
  const db = getDb();

  const [created] = await db
    .insert(T_Sesi_Pendampingan)
    .values({
      id_pendampingan: data.id_pendampingan,
      pertemuan_ke: data.pertemuan_ke,
      tanggal_waktu: waktuEpoch,
      mode: data.mode,
      lokasi_atau_tautan: data.lokasi_atau_tautan || null,
      ringkasan: data.ringkasan || null,
      status: data.status,
      dicatat_oleh: session.idPerisai,
      created_at: nowEpoch,
      updated_at: nowEpoch,
    })
    .returning();
  if (!created) {
    return { ok: false, error: 'Gagal menyimpan sesi mentoring.' };
  }

  revalidatePath('/kompres/mentoring');
  revalidatePath('/mentoring');
  return { ok: true, data: { id_sesi_pendampingan: created.id_sesi_pendampingan } };
}

/**
 * Kompres menambahkan PR / tugas tindak lanjut pada satu sesi pertemuan.
 */
export async function createMentoringTask(rawInput: {
  id_sesi_pendampingan: number;
  judul_tugas: string;
  deskripsi?: string;
  tenggat: string;
}): Promise<ActionResult<{ id_tugas: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:mentoring:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat menambahkan PR mentoring.',
    };
  }

  const parsed = createMentoringTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Data PR tidak valid.' };
  }

  const db = getDb();
  const [sesiRow] = await db
    .select({
      id_sesi_pendampingan: T_Sesi_Pendampingan.id_sesi_pendampingan,
      id_pengaju: T_Pendampingan.id_pengaju,
    })
    .from(T_Sesi_Pendampingan)
    .innerJoin(
      T_Pendampingan,
      eq(T_Pendampingan.id_pendampingan, T_Sesi_Pendampingan.id_pendampingan),
    )
    .where(eq(T_Sesi_Pendampingan.id_sesi_pendampingan, parsed.data.id_sesi_pendampingan))
    .limit(1);
  if (!sesiRow) {
    return { ok: false, error: 'Sesi pertemuan tidak ditemukan.' };
  }

  const nowEpoch = Math.floor(Date.now() / 1000);
  const [created] = await db
    .insert(T_Tugas_Pendampingan)
    .values({
      id_sesi_pendampingan: sesiRow.id_sesi_pendampingan,
      id_perisai: sesiRow.id_pengaju,
      judul_tugas: parsed.data.judul_tugas,
      deskripsi: parsed.data.deskripsi || null,
      tenggat: parsed.data.tenggat,
      status: 'belum',
      created_at: nowEpoch,
      updated_at: nowEpoch,
    })
    .returning();
  if (!created) {
    return { ok: false, error: 'Gagal menyimpan PR mentoring.' };
  }

  revalidatePath('/kompres/mentoring');
  revalidatePath('/mentoring');
  return { ok: true, data: { id_tugas: created.id_tugas } };
}

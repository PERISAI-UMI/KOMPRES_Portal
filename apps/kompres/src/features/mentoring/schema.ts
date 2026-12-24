import { z } from 'zod';

export type MentorTipe = 'pengurus' | 'alumni' | 'eksternal';
export type PendampinganJenis = 'mentor' | 'pendamping_lomba';
export type PendampinganStatus = 'menunggu' | 'dijadwalkan' | 'berjalan' | 'selesai' | 'ditolak';
export type SesiMode = 'daring' | 'luring';
export type SesiStatus = 'terjadwal' | 'selesai' | 'batal';
export type TugasStatus = 'belum' | 'proses' | 'selesai';

export const MENTOR_TIPE_LABELS: Record<MentorTipe, string> = {
  alumni: 'Alumni PERISAI',
  pengurus: 'Pengurus aktif',
  eksternal: 'Mentor eksternal / dosen',
};

export const PENDAMPINGAN_JENIS_LABELS: Record<PendampinganJenis, string> = {
  mentor: 'Permintaan mentor karya',
  pendamping_lomba: 'Pendamping lomba',
};

export const PENDAMPINGAN_STATUS_LABELS: Record<PendampinganStatus, string> = {
  menunggu: 'Menunggu penugasan',
  dijadwalkan: 'Dijadwalkan',
  berjalan: 'Sedang berjalan',
  selesai: 'Selesai',
  ditolak: 'Ditolak',
};

export const TUGAS_STATUS_LABELS: Record<TugasStatus, string> = {
  belum: 'Belum dikerjakan',
  proses: 'Sedang dikerjakan',
  selesai: 'Selesai',
};

/**
 * SOP Kompres F: Permintaan mentor paling lambat 14 hari sebelum submit.
 * Enforcement sesuai spec: peringatan (tidak memblokir pengajuan).
 */
export function checkSopH14Warning(
  targetSubmitYmd: string,
  nowEpoch = Math.floor(Date.now() / 1000),
): { daysUntilSubmit: number; isLate: boolean } {
  const parts = targetSubmitYmd.split('-').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return { daysUntilSubmit: 0, isLate: true };
  }
  const [year, month, day] = parts as [number, number, number];
  // 23:59:59 WITA (UTC+8)
  const targetEpoch = Math.floor(Date.UTC(year, month - 1, day, 15, 59, 59) / 1000);
  const daysUntilSubmit = Math.floor((targetEpoch - nowEpoch) / 86_400);
  return {
    daysUntilSubmit,
    isLate: daysUntilSubmit < 14,
  };
}

/** Konversi YYYY-MM-DD + HH:MM (WITA UTC+8) menjadi epoch detik. */
export function witaDateTimeToEpoch(dateYmd: string, timeHm: string): number {
  const [year, month, day] = dateYmd.split('-').map((v) => Number.parseInt(v, 10)) as [
    number,
    number,
    number,
  ];
  const [hour, minute] = timeHm.split(':').map((v) => Number.parseInt(v, 10)) as [number, number];
  // WITA = UTC+8 → kurangi 8 jam
  return Math.floor(Date.UTC(year, month - 1, day, (hour || 9) - 8, minute || 0, 0) / 1000);
}

const dateYmdSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD.');

const optionalUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((val) => val === '' || /^https?:\/\//i.test(val), {
    message: 'Tautan harus diawali http:// atau https://.',
  })
  .optional()
  .default('');

export const saveMentorSchema = z.object({
  id_mentor: z.coerce.number().int().positive().optional(),
  id_perisai: z.string().trim().max(32).optional().default(''),
  nama_mentor: z
    .string()
    .trim()
    .min(2, 'Nama mentor minimal 2 karakter.')
    .max(120, 'Nama mentor maksimal 120 karakter.'),
  tipe: z.enum(['pengurus', 'alumni', 'eksternal']).default('alumni'),
  bidang_keahlian: z
    .string()
    .trim()
    .min(2, 'Isi bidang keahlian mentor (mis. KTI, Debat, Business Plan).')
    .max(160),
  instansi_atau_gen: z.string().trim().max(120).optional().default(''),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === '' || v.includes('@'), 'Format email tidak valid.')
    .optional()
    .default(''),
  no_wa: z.string().trim().max(32).optional().default(''),
  is_active: z.boolean().default(true),
  catatan: z.string().trim().max(400).optional().default(''),
});

export type SaveMentorInput = z.input<typeof saveMentorSchema>;

export const createMentoringRequestSchema = z.object({
  jenis: z.enum(['mentor', 'pendamping_lomba']).default('mentor'),
  judul_lomba: z
    .string()
    .trim()
    .min(3, 'Judul lomba minimal 3 karakter.')
    .max(160, 'Judul lomba maksimal 160 karakter.'),
  id_kategori: z.coerce.number().int().positive().nullable().optional().default(null),
  id_partisipasi: z.coerce.number().int().positive().nullable().optional().default(null),
  target_submit: dateYmdSchema,
  link_draft_karya: optionalUrlSchema,
  catatan_pengaju: z
    .string()
    .trim()
    .min(5, 'Jelaskan singkat kebutuhan bimbingan minimal 5 karakter.')
    .max(1000),
});

export type CreateMentoringRequestInput = z.input<typeof createMentoringRequestSchema>;

export const updateMentoringAssignmentSchema = z.object({
  id_pendampingan: z.coerce.number().int().positive(),
  id_mentor: z.coerce.number().int().positive().nullable().optional().default(null),
  status: z.enum(['menunggu', 'dijadwalkan', 'berjalan', 'selesai', 'ditolak']),
  catatan_kompres: z.string().trim().max(600).optional().default(''),
});

export const createMentoringSessionSchema = z.object({
  id_pendampingan: z.coerce.number().int().positive(),
  pertemuan_ke: z.coerce.number().int().min(1).max(30).default(1),
  tanggal_date: dateYmdSchema,
  jam_hm: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, 'Format jam harus HH:MM.')
    .default('19:30'),
  mode: z.enum(['daring', 'luring']).default('daring'),
  lokasi_atau_tautan: z.string().trim().max(300).optional().default(''),
  ringkasan: z.string().trim().max(1000).optional().default(''),
  status: z.enum(['terjadwal', 'selesai', 'batal']).default('terjadwal'),
});

export const createMentoringTaskSchema = z.object({
  id_sesi_pendampingan: z.coerce.number().int().positive(),
  judul_tugas: z.string().trim().min(3, 'Judul PR minimal 3 karakter.').max(160),
  deskripsi: z.string().trim().max(600).optional().default(''),
  tenggat: dateYmdSchema,
});

export const updateMentoringTaskSchema = z.object({
  id_tugas: z.coerce.number().int().positive(),
  status: z.enum(['belum', 'proses', 'selesai']),
  link_hasil: optionalUrlSchema,
});

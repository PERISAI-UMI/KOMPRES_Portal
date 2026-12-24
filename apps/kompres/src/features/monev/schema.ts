import { z } from 'zod';

/**
 * Aturan Monev & Rapor Merah (Keputusan 2026-12-25):
 * - Tanpa target minimal angka; patokan memakai indikator:
 *   * Merah  : 0–1 lomba (masuk Rapor Merah & Treatment H+14)
 *   * Kuning : 2 lomba
 *   * Hijau  : >= 3 lomba
 * - Sanksi otomatis -25 poin bila melewati H+14 tanpa pembaruan lomba baru.
 */
export const DEFAULT_RED_MAX = 1;
export const DEFAULT_YELLOW_MAX = 2;
export const DEFAULT_TREATMENT_DAYS = 14;
export const TREATMENT_SANCTION_POINTS = -25;

export type MonevIndicator = 'merah' | 'kuning' | 'hijau';
export type MonevSessionStatus = 'draft' | 'dibuka' | 'ditutup';
export type RaporJenis = 'nihil_partisipasi' | 'belum_capai_target';
export type TreatmentHasil = 'dalam_treatment' | 'lulus_treatment' | 'gagal_treatment';

export const INDICATOR_LABELS: Record<MonevIndicator, string> = {
  merah: 'Merah (Rapor Merah)',
  kuning: 'Kuning (Perlu ditingkatkan)',
  hijau: 'Hijau (Aman)',
};

export const INDICATOR_SHORT_LABELS: Record<MonevIndicator, string> = {
  merah: 'Merah',
  kuning: 'Kuning',
  hijau: 'Hijau',
};

export const SESSION_STATUS_LABELS: Record<MonevSessionStatus, string> = {
  draft: 'Draf',
  dibuka: 'Dibuka',
  ditutup: 'Ditutup',
};

export const RAPOR_JENIS_LABELS: Record<RaporJenis, string> = {
  nihil_partisipasi: 'Nihil partisipasi (0 lomba)',
  belum_capai_target: 'Belum capai indikator aman (1 lomba)',
};

export const TREATMENT_HASIL_LABELS: Record<TreatmentHasil, string> = {
  dalam_treatment: 'Dalam masa Treatment',
  lulus_treatment: 'Lulus Treatment',
  gagal_treatment: 'Gagal Treatment (-25 poin)',
};

export function computeMonevIndicator(
  jumlahLomba: number,
  batasMerahMaks = DEFAULT_RED_MAX,
  batasKuningMaks = DEFAULT_YELLOW_MAX,
): MonevIndicator {
  const count = Math.max(0, Math.floor(jumlahLomba));
  if (count <= batasMerahMaks) return 'merah';
  if (count <= batasKuningMaks) return 'kuning';
  return 'hijau';
}

export function computeRaporJenis(jumlahLomba: number): RaporJenis {
  return jumlahLomba <= 0 ? 'nihil_partisipasi' : 'belum_capai_target';
}

export interface TreatmentEvalInput {
  jumlahLombaAwal: number;
  jumlahLombaTerakhir: number;
  lombaBaruSelamaTreatment: number;
  tenggatEpoch: number;
  nowEpoch: number;
}

export interface TreatmentEvalOutput {
  hasil: TreatmentHasil;
  poinSanksi: number;
  sisaHari: number;
  isOverdue: boolean;
}

/**
 * Evaluasi murni status Treatment H+14:
 * - Lulus jika pengurus sudah melaporkan lomba baru selama masa Treatment
 *   atau total lombanya bertambah dari snapshot awal.
 * - Gagal + sanksi otomatis -25 poin jika sudah melewati tenggat H+14 tanpa pembaruan.
 */
export function evaluateTreatmentOutcome(input: TreatmentEvalInput): TreatmentEvalOutput {
  const hasNewReport =
    input.lombaBaruSelamaTreatment > 0 || input.jumlahLombaTerakhir > input.jumlahLombaAwal;

  if (hasNewReport) {
    return {
      hasil: 'lulus_treatment',
      poinSanksi: 0,
      sisaHari: 0,
      isOverdue: false,
    };
  }

  const remainingSec = input.tenggatEpoch - input.nowEpoch;
  if (remainingSec <= 0) {
    return {
      hasil: 'gagal_treatment',
      poinSanksi: TREATMENT_SANCTION_POINTS,
      sisaHari: 0,
      isOverdue: true,
    };
  }

  return {
    hasil: 'dalam_treatment',
    poinSanksi: 0,
    sisaHari: Math.max(1, Math.ceil(remainingSec / 86_400)),
    isOverdue: false,
  };
}

const dateYmdSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD.');

export const createMonevSessionSchema = z
  .object({
    nomor_monev: z.coerce.number().int().min(1, 'Nomor monev minimal 1.').max(12, 'Maksimal 12.'),
    judul: z
      .string()
      .trim()
      .min(3, 'Judul sesi monev minimal 3 karakter.')
      .max(140, 'Judul maksimal 140 karakter.'),
    tanggal_mulai: dateYmdSchema,
    tanggal_selesai: dateYmdSchema,
    tenggat_isi_date: dateYmdSchema,
    tenggat_treatment_hari: z.coerce.number().int().min(1).max(60).default(DEFAULT_TREATMENT_DAYS),
    batas_merah_maks: z.coerce.number().int().min(0).max(5).default(DEFAULT_RED_MAX),
    batas_kuning_maks: z.coerce.number().int().min(1).max(10).default(DEFAULT_YELLOW_MAX),
    catatan: z.string().trim().max(500).optional().default(''),
    langsung_buka: z.boolean().optional().default(true),
  })
  .refine((d) => d.tanggal_selesai >= d.tanggal_mulai, {
    message: 'Tanggal selesai harus sama atau setelah tanggal mulai.',
    path: ['tanggal_selesai'],
  })
  .refine((d) => d.batas_kuning_maks > d.batas_merah_maks, {
    message: 'Batas kuning harus lebih besar dari batas merah.',
    path: ['batas_kuning_maks'],
  });

export type CreateMonevSessionInput = z.input<typeof createMonevSessionSchema>;

export const setMonevStatusSchema = z.object({
  id_sesi: z.coerce.number().int().positive(),
  status: z.enum(['draft', 'dibuka', 'ditutup']),
});

export const teamRatingSchema = z.object({
  id_partisipasi: z.coerce.number().int().positive(),
  rating_keaktifan: z.coerce.number().int().min(1).max(5),
  ringkasan_progres: z.string().trim().max(400).optional().default(''),
});

export const submitMonevResponseSchema = z.object({
  id_sesi: z.coerce.number().int().positive(),
  kendala: z
    .string()
    .trim()
    .min(5, 'Tuliskan kendala utama minimal 5 karakter (atau tulis "Tidak ada kendala").')
    .max(1000, 'Kendala maksimal 1000 karakter.'),
  rencana_berikutnya: z
    .string()
    .trim()
    .min(5, 'Tuliskan rencana lomba berikutnya minimal 5 karakter.')
    .max(1000, 'Rencana maksimal 1000 karakter.'),
  butuh_pendampingan: z.boolean().default(false),
  catatan_umum: z.string().trim().max(800).optional().default(''),
  team_ratings: z.array(teamRatingSchema).max(20).optional().default([]),
  catatan_sensitif: z.string().trim().max(1500).optional().default(''),
  id_partisipasi_sensitif: z.coerce.number().int().positive().nullable().optional().default(null),
});

export type SubmitMonevResponseInput = z.input<typeof submitMonevResponseSchema>;

export const updateRaporNoteSchema = z.object({
  id_rapor: z.coerce.number().int().positive(),
  catatan: z.string().trim().max(600),
});

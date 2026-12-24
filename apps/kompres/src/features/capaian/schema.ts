import { z } from 'zod';

/** Konstanta SOP PSDM Lampiran I Tabel D no. 4 (tidak disimpan di M_Capaian_Lomba). */
export const BONUS_KETUA_TIM_POIN = 10;
export const BONUS_KETUA_TIM_LABEL = 'Ketua Tim Lomba';
export const BONUS_KETUA_TIM_SOP_REF = 'Lampiran I Tabel D no. 4';

export const CAPAIAN_STAGES = ['submit', 'finalis', 'pemenang'] as const;
export type CapaianStage = (typeof CAPAIAN_STAGES)[number];

export const CAPAIAN_STAGE_LABELS: Record<CapaianStage, string> = {
  submit: 'Submit',
  finalis: 'Finalis',
  pemenang: 'Pemenang',
};

export const capaianSchema = z
  .object({
    id_capaian: z.number().int().positive().optional(),
    kode: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine(
        (val) => /^[A-Z0-9_]{2,40}$/.test(val),
        'Kode hanya boleh huruf kapital, angka, dan garis bawah (2–40 karakter).',
      ),
    nama: z
      .string()
      .trim()
      .min(3, 'Nama capaian minimal 3 karakter.')
      .max(200, 'Nama capaian maksimal 200 karakter.'),
    tahap: z.enum(CAPAIAN_STAGES, {
      error: 'Pilih tahap yang valid: Submit, Finalis, atau Pemenang.',
    }),
    ditetapkan_psdm: z.boolean().default(false),
    poin: z.number().int('Poin harus bilangan bulat.').min(0, 'Poin tidak boleh negatif.').max(500, 'Poin maksimal 500.').nullable(),
    sop_ref: z
      .string()
      .trim()
      .min(1, 'Referensi SOP wajib diisi (tulis "-" jika tidak ada).')
      .max(40, 'Referensi SOP maksimal 40 karakter.'),
    is_v1: z.boolean().default(true),
    hanya_kategori_utama: z.boolean().default(false),
    urutan: z.coerce
      .number()
      .int('Urutan harus berupa bilangan bulat.')
      .min(0, 'Urutan tidak boleh negatif.')
      .max(999, 'Urutan maksimal 999.'),
    is_active: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (!data.ditetapkan_psdm && data.poin === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['poin'],
        message: 'Isi angka poin atau tandai sebagai "Ditetapkan PSDM".',
      });
    }
  });

export type CapaianInput = z.infer<typeof capaianSchema>;

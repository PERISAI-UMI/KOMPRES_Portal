import { z } from 'zod';

export const VERIFY_DECISIONS = ['setujui', 'tolak'] as const;
export type VerifyDecision = (typeof VERIFY_DECISIONS)[number];

export const verifyStageSchema = z
  .object({
    id_tahap: z.number().int().positive('ID tahap tidak valid.'),
    keputusan: z.enum(VERIFY_DECISIONS, {
      error: 'Pilih keputusan verifikasi: Setujui atau Tolak.',
    }),
    id_capaian: z.number().int().positive().nullable().optional().default(null),
    catatan_verifikasi: z
      .string()
      .trim()
      .max(1000, 'Catatan maksimal 1000 karakter.')
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional()
      .default(null),
  })
  .superRefine((data, ctx) => {
    if (data.keputusan === 'setujui' && !data.id_capaian) {
      ctx.addIssue({
        code: 'custom',
        path: ['id_capaian'],
        message: 'Pilih capaian dari katalog SOP sebelum menyetujui tahap.',
      });
    }
    if (data.keputusan === 'tolak') {
      if (!data.catatan_verifikasi || data.catatan_verifikasi.length < 10) {
        ctx.addIssue({
          code: 'custom',
          path: ['catatan_verifikasi'],
          message: 'Catatan penolakan minimal 10 karakter.',
        });
      }
    }
  });

export type VerifyStageInput = z.input<typeof verifyStageSchema>;

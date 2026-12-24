import { z } from 'zod';
import { isValidEmailAddress, parseExternalEmailList } from './rules';

export const RECIPIENT_TARGET_TYPES = [
  'semua_pengurus',
  'departemen',
  'peserta_lomba',
  'manual',
] as const;
export type RecipientTargetType = (typeof RECIPIENT_TARGET_TYPES)[number];

export const RECIPIENT_TARGET_LABELS: Record<RecipientTargetType, string> = {
  semua_pengurus: 'Semua pengurus aktif',
  departemen: 'Satu departemen',
  peserta_lomba: 'Peserta pada satu lomba',
  manual: 'Pilih anggota manual',
};

const optionalTautanSchema = z
  .string()
  .trim()
  .transform((val) => (val === '' ? null : val))
  .refine(
    (val) => {
      if (val === null) return true;
      if (val.startsWith('/')) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    'Tautan harus berupa jalur portal (diawali "/") atau URL http/https yang valid.',
  );

export const composeNotificationSchema = z
  .object({
    target_type: z.enum(RECIPIENT_TARGET_TYPES),
    id_departemen: z.number().int().positive().nullable().optional().default(null),
    id_partisipasi: z.number().int().positive().nullable().optional().default(null),
    selected_prns: z.array(z.string().trim().min(1)).default([]),
    external_emails_raw: z.string().optional().default(''),
    judul: z
      .string()
      .trim()
      .min(3, 'Judul pesan minimal 3 karakter.')
      .max(120, 'Judul pesan maksimal 120 karakter.'),
    isi: z
      .string()
      .trim()
      .min(10, 'Isi pesan minimal 10 karakter.')
      .max(2000, 'Isi pesan maksimal 2000 karakter.'),
    tautan: optionalTautanSchema.optional().default(null),
    jadwal_kirim_wita: z
      .string()
      .trim()
      .transform((v) => (v === '' ? null : v))
      .refine(
        (v) => v === null || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v),
        'Format jadwal kirim tidak valid.',
      )
      .optional()
      .default(null),
  })
  .superRefine((data, ctx) => {
    const ext = parseExternalEmailList(data.external_emails_raw);
    if (ext.invalid.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['external_emails_raw'],
        message: `Alamat email luar tidak valid: ${ext.invalid.slice(0, 3).join(', ')}`,
      });
    }

    if (data.target_type === 'departemen' && !data.id_departemen) {
      ctx.addIssue({
        code: 'custom',
        path: ['id_departemen'],
        message: 'Pilih departemen tujuan terlebih dahulu.',
      });
    }

    if (data.target_type === 'peserta_lomba' && !data.id_partisipasi) {
      ctx.addIssue({
        code: 'custom',
        path: ['id_partisipasi'],
        message: 'Pilih lomba tujuan terlebih dahulu.',
      });
    }

    if (
      data.target_type === 'manual' &&
      data.selected_prns.length === 0 &&
      ext.valid.length === 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['selected_prns'],
        message: 'Pilih minimal satu pengurus atau tuliskan alamat email luar.',
      });
    }
  });

export type ComposeNotificationInput = z.input<typeof composeNotificationSchema>;

export const markEmailProblemSchema = z.object({
  email: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .refine(isValidEmailAddress, 'Masukkan alamat email yang valid.'),
  id_perisai: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v.toUpperCase()))
    .nullable()
    .optional()
    .default(null),
  alasan: z
    .string()
    .trim()
    .min(5, 'Tuliskan keterangan masalah email minimal 5 karakter.')
    .max(300, 'Keterangan maksimal 300 karakter.'),
  resolved: z.boolean().optional().default(false),
});

export type MarkEmailProblemInput = z.input<typeof markEmailProblemSchema>;

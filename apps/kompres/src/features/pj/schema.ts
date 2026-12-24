import { z } from 'zod';

export const TRISULA_PRESETS = [
  'Trisula — Ketua Umum',
  'Trisula — Sekretaris Umum',
  'Trisula — Bendahara Umum',
] as const;

export const assignPjSchema = z
  .object({
    id_perisai: z.string().trim().min(3, 'Pilih pengurus Kompres sebagai PJ.'),
    target_type: z.enum(['departemen', 'trisula']),
    id_departemen: z.coerce.number().int().positive().nullable().optional().default(null),
    trisula: z.string().trim().max(120).optional().default(''),
    catatan: z.string().trim().max(400).optional().default(''),
  })
  .refine(
    (d) =>
      (d.target_type === 'departemen' && d.id_departemen !== null) ||
      (d.target_type === 'trisula' && d.trisula.length >= 2),
    {
      message: 'Pilih departemen atau isi nama unit Trisula yang didampingi.',
      path: ['id_departemen'],
    },
  );

export type AssignPjInput = z.input<typeof assignPjSchema>;

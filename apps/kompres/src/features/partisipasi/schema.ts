import { z } from 'zod';
import { COMPETITION_SCALES } from '@/features/kompetisi/schema';

export const PARTICIPATION_STAGES = ['submit', 'finalis', 'pemenang'] as const;
export type ParticipationStage = (typeof PARTICIPATION_STAGES)[number];

export const STAGE_LABELS: Record<ParticipationStage, string> = {
  submit: 'Submit karya / pendaftaran',
  finalis: 'Lolos finalis',
  pemenang: 'Pemenang / penghargaan',
};

export const STAGE_SHORT_LABELS: Record<ParticipationStage, string> = {
  submit: 'Submit',
  finalis: 'Finalis',
  pemenang: 'Pemenang',
};

export const ACTIVITY_TYPES = ['lomba', 'beasiswa', 'pendanaan'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  lomba: 'Lomba',
  beasiswa: 'Beasiswa',
  pendanaan: 'Pendanaan',
};

export const EXECUTION_MODES = ['daring', 'luring'] as const;
export type ExecutionMode = (typeof EXECUTION_MODES)[number];

export const EXECUTION_MODE_LABELS: Record<ExecutionMode, string> = {
  daring: 'Daring (online)',
  luring: 'Luring (tatap muka)',
};

export const WINNER_CODES = [
  'juara_1',
  'juara_2',
  'juara_3',
  'juara_harapan',
  'penghargaan_khusus',
] as const;
export type WinnerCode = (typeof WINNER_CODES)[number];

export const WINNER_CODE_LABELS: Record<WinnerCode, string> = {
  juara_1: 'Juara 1',
  juara_2: 'Juara 2',
  juara_3: 'Juara 3',
  juara_harapan: 'Juara harapan',
  penghargaan_khusus: 'Penghargaan khusus (Best Paper, Favorit, dll.)',
};

export const EVIDENCE_FILE_KINDS = [
  'pamflet',
  'bukti_submit',
  'bukti_finalis',
  'sertifikat',
  'karya',
  'dokumentasi',
] as const;
export type EvidenceFileKind = (typeof EVIDENCE_FILE_KINDS)[number];

export const EVIDENCE_FILE_LABELS: Record<EvidenceFileKind, string> = {
  pamflet: 'Pamflet atau brosur lomba',
  bukti_submit: 'Bukti submit karya atau pendaftaran',
  bukti_finalis: 'Bukti lolos finalis',
  sertifikat: 'Sertifikat penyelenggara',
  karya: 'Berkas karya yang dimenangkan',
  dokumentasi: 'Foto dokumentasi kegiatan',
};

export const FILE_LIMIT_BY_KIND: Record<EvidenceFileKind, number> = {
  pamflet: 1,
  bukti_submit: 1,
  bukti_finalis: 1,
  sertifikat: 1,
  karya: 1,
  dokumentasi: 5,
};

export const stageFileItemSchema = z.object({
  id_media: z.string().trim().min(1, 'ID berkas tidak valid.'),
  jenis_berkas: z.enum(EVIDENCE_FILE_KINDS),
});

export type StageFileItem = z.infer<typeof stageFileItemSchema>;

export interface StageFileRequirement {
  required: EvidenceFileKind[];
  optional: EvidenceFileKind[];
}

/** Sesuai business_rules.files.required_by_stage */
export function getStageFileRequirements(
  tahap: ParticipationStage,
  hasKompetisi: boolean,
): StageFileRequirement {
  if (tahap === 'submit') {
    return hasKompetisi
      ? { required: ['bukti_submit'], optional: ['pamflet'] }
      : { required: ['bukti_submit', 'pamflet'], optional: [] };
  }
  if (tahap === 'finalis') {
    return { required: ['bukti_finalis'], optional: [] };
  }
  return { required: ['sertifikat', 'dokumentasi'], optional: ['karya'] };
}

export function validateStageFiles(params: {
  tahap: ParticipationStage;
  hasKompetisi: boolean;
  files: readonly StageFileItem[];
}): { ok: true } | { ok: false; error: string } {
  const req = getStageFileRequirements(params.tahap, params.hasKompetisi);
  const allowedKinds = new Set<EvidenceFileKind>([...req.required, ...req.optional]);
  const counts = new Map<EvidenceFileKind, number>();

  for (const file of params.files) {
    if (!allowedKinds.has(file.jenis_berkas)) {
      return {
        ok: false,
        error: `Jenis berkas "${EVIDENCE_FILE_LABELS[file.jenis_berkas]}" tidak berlaku untuk tahap ${STAGE_SHORT_LABELS[params.tahap]}.`,
      };
    }
    const nextCount = (counts.get(file.jenis_berkas) ?? 0) + 1;
    const maxAllowed = FILE_LIMIT_BY_KIND[file.jenis_berkas];
    if (nextCount > maxAllowed) {
      return {
        ok: false,
        error: `Jumlah berkas "${EVIDENCE_FILE_LABELS[file.jenis_berkas]}" maksimal ${maxAllowed}.`,
      };
    }
    counts.set(file.jenis_berkas, nextCount);
  }

  for (const kind of req.required) {
    if ((counts.get(kind) ?? 0) < 1) {
      if (kind === 'sertifikat') {
        return { ok: false, error: 'Sertifikat wajib diunggah untuk tahap pemenang.' };
      }
      if (kind === 'dokumentasi') {
        return { ok: false, error: 'Dokumentasi kegiatan wajib diunggah untuk tahap pemenang.' };
      }
      if (kind === 'pamflet') {
        return {
          ok: false,
          error: 'Pamflet atau brosur lomba wajib diunggah jika lomba tidak dipilih dari daftar peluang.',
        };
      }
      return {
        ok: false,
        error: `${EVIDENCE_FILE_LABELS[kind]} wajib diunggah untuk tahap ${STAGE_SHORT_LABELS[params.tahap]}.`,
      };
    }
  }

  return { ok: true };
}

export const teamMemberInputSchema = z.object({
  id_perisai: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v.toUpperCase()))
    .nullable()
    .default(null),
  nama_anggota: z
    .string()
    .trim()
    .min(2, 'Nama anggota tim minimal 2 karakter.')
    .max(120, 'Nama anggota tim maksimal 120 karakter.'),
});

export type TeamMemberInput = z.infer<typeof teamMemberInputSchema>;

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pilih tanggal yang valid (YYYY-MM-DD).');

export const createParticipationSchema = z
  .object({
    id_kompetisi: z.number().int().positive().nullable().optional().default(null),
    judul_kompetisi: z
      .string()
      .trim()
      .max(180, 'Judul kompetisi maksimal 180 karakter.')
      .optional()
      .default(''),
    penyelenggara: z
      .string()
      .trim()
      .max(150, 'Nama penyelenggara maksimal 150 karakter.')
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional()
      .default(null),
    id_kategori: z.number().int().positive().nullable().optional().default(null),
    kategori_lain: z
      .string()
      .trim()
      .max(80, 'Nama kategori lain maksimal 80 karakter.')
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional()
      .default(null),
    tingkat: z.enum(COMPETITION_SCALES, {
      error: 'Pilih tingkat lomba: Universitas, Regional, Nasional, atau Internasional.',
    }),
    judul_karya: z
      .string()
      .trim()
      .max(250, 'Judul karya maksimal 250 karakter.')
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional()
      .default(null),
    jenis_kegiatan: z.enum(ACTIVITY_TYPES).default('lomba'),
    mode_pelaksanaan: z.enum(EXECUTION_MODES).nullable().optional().default(null),
    luar_kota: z.boolean().default(false),
    jenis_peserta: z.enum(['individu', 'tim']),
    anggota: z.array(teamMemberInputSchema).max(15, 'Anggota tim maksimal 15 orang.').default([]),
    tahap: z.enum(PARTICIPATION_STAGES),
    tanggal: isoDateSchema,
    kode_peringkat: z.enum(WINNER_CODES).nullable().optional().default(null),
    label_peringkat: z
      .string()
      .trim()
      .max(100, 'Label peringkat maksimal 100 karakter.')
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional()
      .default(null),
    berkas: z.array(stageFileItemSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (!data.id_kompetisi && data.judul_kompetisi.length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['judul_kompetisi'],
        message: 'Judul kompetisi minimal 3 karakter jika tidak memilih dari daftar peluang.',
      });
    }

    if (!data.id_kompetisi && !data.id_kategori && !data.kategori_lain) {
      ctx.addIssue({
        code: 'custom',
        path: ['id_kategori'],
        message: 'Pilih kategori lomba atau tuliskan kategori lainnya.',
      });
    }

    if (data.jenis_peserta === 'tim' && data.anggota.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['anggota'],
        message: 'Tambahkan minimal satu rekan tim untuk lomba beregu.',
      });
    }

    if (data.tahap === 'pemenang') {
      if (!data.kode_peringkat) {
        ctx.addIssue({
          code: 'custom',
          path: ['kode_peringkat'],
          message: 'Pilih kategori peringkat untuk tahap pemenang.',
        });
      }
      if (!data.label_peringkat) {
        ctx.addIssue({
          code: 'custom',
          path: ['label_peringkat'],
          message: 'Tuliskan label peringkat (mis. Juara 1 atau Best Paper).',
        });
      }
    }

    const fileCheck = validateStageFiles({
      tahap: data.tahap,
      hasKompetisi: Boolean(data.id_kompetisi),
      files: data.berkas,
    });
    if (!fileCheck.ok) {
      ctx.addIssue({
        code: 'custom',
        path: ['berkas'],
        message: fileCheck.error,
      });
    }
  });

export type CreateParticipationInput = z.input<typeof createParticipationSchema>;

export const addStageSchema = z
  .object({
    id_partisipasi: z.number().int().positive(),
    tahap: z.enum(PARTICIPATION_STAGES),
    tanggal: isoDateSchema,
    kode_peringkat: z.enum(WINNER_CODES).nullable().optional().default(null),
    label_peringkat: z
      .string()
      .trim()
      .max(100, 'Label peringkat maksimal 100 karakter.')
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional()
      .default(null),
    berkas: z.array(stageFileItemSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.tahap === 'pemenang') {
      if (!data.kode_peringkat) {
        ctx.addIssue({
          code: 'custom',
          path: ['kode_peringkat'],
          message: 'Pilih kategori peringkat untuk tahap pemenang.',
        });
      }
      if (!data.label_peringkat) {
        ctx.addIssue({
          code: 'custom',
          path: ['label_peringkat'],
          message: 'Tuliskan label peringkat (mis. Juara 1 atau Best Paper).',
        });
      }
    }
  });

export type AddStageInput = z.input<typeof addStageSchema>;

export const resubmitStageSchema = z.object({
  id_tahap: z.number().int().positive(),
  tanggal: isoDateSchema,
  kode_peringkat: z.enum(WINNER_CODES).nullable().optional().default(null),
  label_peringkat: z
    .string()
    .trim()
    .max(100, 'Label peringkat maksimal 100 karakter.')
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional()
    .default(null),
  berkas: z.array(stageFileItemSchema).default([]),
});

export type ResubmitStageInput = z.input<typeof resubmitStageSchema>;

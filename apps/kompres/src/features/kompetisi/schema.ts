import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { TIMEZONE, formatWitaDate } from '@/lib/time';

export const categorySchema = z.object({
  id_kategori: z.number().int().positive().optional(),
  nama_kategori: z
    .string()
    .trim()
    .min(2, 'Nama kategori minimal 2 karakter.')
    .max(60, 'Nama kategori maksimal 60 karakter.'),
  urutan: z.coerce
    .number()
    .int('Urutan harus berupa bilangan bulat.')
    .min(0, 'Urutan tidak boleh negatif.')
    .max(999, 'Urutan maksimal 999.'),
  is_utama: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export type CategoryInput = z.infer<typeof categorySchema>;

export const COMPETITION_SCALES = [
  'Universitas',
  'Regional',
  'Nasional',
  'Internasional',
] as const;
export type CompetitionScale = (typeof COMPETITION_SCALES)[number];

export const PARTICIPANT_TYPES = ['individu', 'tim', 'keduanya'] as const;
export type ParticipantType = (typeof PARTICIPANT_TYPES)[number];

export const PARTICIPANT_TYPE_LABELS: Record<ParticipantType, string> = {
  individu: 'Individu',
  tim: 'Tim',
  keduanya: 'Individu atau tim',
};

// TODO(open_decision:tipe_kompetisi): tulis hanya lomba, beasiswa, seminar sampai pemetaan MAGANG di CMS diperiksa
export const OPPORTUNITY_TYPES = ['lomba', 'beasiswa', 'seminar'] as const;
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];

export const OPPORTUNITY_TYPE_LABELS: Record<string, string> = {
  lomba: 'Lomba',
  beasiswa: 'Beasiswa',
  seminar: 'Seminar',
  hibah: 'Hibah',
};

export const OPPORTUNITY_STATUSES = ['published', 'draft', 'archived'] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

export const OPPORTUNITY_STATUS_LABELS: Record<OpportunityStatus, string> = {
  published: 'Terbit',
  draft: 'Draf',
  archived: 'Arsip',
};

const optionalUrlSchema = z
  .string()
  .trim()
  .transform((val) => (val === '' ? null : val))
  .refine(
    (val) => {
      if (val === null) return true;
      if (val.startsWith('/api/berkas/')) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    'Masukkan tautan URL yang valid (diawali http:// atau https://).',
  );

export const opportunitySchema = z.object({
  id_kompetisi: z.number().int().positive().optional(),
  expected_updated_at: z.number().int().nonnegative().optional(),
  nama_kompetisi: z
    .string()
    .trim()
    .min(3, 'Nama kompetisi minimal 3 karakter.')
    .max(180, 'Nama kompetisi maksimal 180 karakter.'),
  slug: z
    .string()
    .trim()
    .max(160, 'Slug maksimal 160 karakter.')
    .refine(
      (val) => val === '' || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(val),
      'Slug hanya boleh huruf kecil, angka, dan tanda hubung (-).',
    )
    .optional()
    .default(''),
  penyelenggara: z
    .string()
    .trim()
    .min(2, 'Nama penyelenggara minimal 2 karakter.')
    .max(150, 'Nama penyelenggara maksimal 150 karakter.'),
  tipe: z.enum(OPPORTUNITY_TYPES, {
    error: 'Pilih tipe peluang: Lomba, Beasiswa, atau Seminar.',
  }),
  id_kategori: z.coerce
    .number()
    .int()
    .positive('Pilih kategori lomba yang valid.'),
  tingkat: z.enum(COMPETITION_SCALES, {
    error: 'Pilih tingkat lomba: Universitas, Regional, Nasional, atau Internasional.',
  }),
  jenis_peserta: z
    .enum(PARTICIPANT_TYPES)
    .nullable()
    .optional()
    .default(null),
  deadline_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pilih tanggal batas pendaftaran (YYYY-MM-DD).'),
  tanggal_pelaksanaan: z
    .string()
    .trim()
    .max(120, 'Tanggal pelaksanaan maksimal 120 karakter.')
    .transform((val) => (val === '' ? null : val))
    .optional()
    .default(null),
  deskripsi: z
    .string()
    .trim()
    .min(10, 'Deskripsi minimal 10 karakter.')
    .max(5000, 'Deskripsi maksimal 5000 karakter.'),
  link_pendaftaran: optionalUrlSchema.optional().default(null),
  link_panduan: optionalUrlSchema.optional().default(null),
  link_poster: optionalUrlSchema.optional().default(null),
  status: z.enum(OPPORTUNITY_STATUSES).default('published'),
});

export type OpportunityInput = z.input<typeof opportunitySchema>;
export type OpportunityParsed = z.infer<typeof opportunitySchema>;

export function slugifyCompetition(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return slug || 'peluang-lomba';
}

/** Konversi YYYY-MM-DD menjadi epoch detik akhir hari WITA (23:59:59+08:00). */
export function witaDateEndToEpoch(isoDate: string): number {
  const ms = Date.parse(`${isoDate}T23:59:59+08:00`);
  if (Number.isNaN(ms)) {
    throw new Error('Format tanggal batas pendaftaran tidak valid.');
  }
  return Math.floor(ms / 1000);
}

/** Konversi epoch detik ke YYYY-MM-DD dalam zona waktu WITA untuk input type="date". */
export function epochToWitaIsoDate(epochSeconds: number | null | undefined): string {
  if (!epochSeconds) return '';
  return formatInTimeZone(new Date(epochSeconds * 1000), TIMEZONE, 'yyyy-MM-dd');
}

export function formatOpportunityWhatsAppText(params: {
  nama_kompetisi: string;
  penyelenggara: string;
  tingkat: string;
  kategori: string;
  jenis_peserta?: string | null;
  deadline_pendaftaran?: number | null;
  link_pendaftaran?: string | null;
  link_panduan?: string | null;
  portalDetailUrl?: string | null;
}): string {
  const lines: string[] = [
    `*INFO PELUANG KOMPRES PERISAI*`,
    `*${params.nama_kompetisi}*`,
    `Penyelenggara: ${params.penyelenggara}`,
    `Tingkat: ${params.tingkat}`,
    `Kategori: ${params.kategori}`,
  ];

  if (params.jenis_peserta && params.jenis_peserta in PARTICIPANT_TYPE_LABELS) {
    lines.push(
      `Peserta: ${PARTICIPANT_TYPE_LABELS[params.jenis_peserta as ParticipantType]}`,
    );
  }

  if (params.deadline_pendaftaran) {
    lines.push(`Batas pendaftaran: ${formatWitaDate(params.deadline_pendaftaran)} WITA`);
  }

  if (params.link_pendaftaran) {
    lines.push(`Pendaftaran: ${params.link_pendaftaran}`);
  }
  if (params.link_panduan) {
    lines.push(`Panduan: ${params.link_panduan}`);
  }
  if (params.portalDetailUrl) {
    lines.push(`Detail & lapor di Portal Kompres: ${params.portalDetailUrl}`);
  }

  return lines.join('\n');
}

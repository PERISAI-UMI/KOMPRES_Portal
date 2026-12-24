import { z } from 'zod';

export const setCustomPointsSchema = z.object({
  id_tahap: z.coerce.number().int().positive('Tahap lomba tidak valid.'),
  poin: z.coerce
    .number()
    .int('Nilai poin harus berupa bilangan bulat.')
    .min(0, 'Nilai poin tidak boleh negatif.')
    .max(100, 'Nilai poin maksimal 100 per penetapan.'),
  alasan: z
    .string()
    .trim()
    .min(5, 'Alasan penetapan minimal 5 karakter agar tercatat jelas di audit.')
    .max(300, 'Alasan penetapan maksimal 300 karakter.'),
});

export type SetCustomPointsInput = z.infer<typeof setCustomPointsSchema>;

export interface PsdmMemberTarget {
  id_perisai: string | null;
  nama_anggota: string;
  peran: string;
}

export interface PlannedPsdmPointEntry {
  id_perisai: string;
  nama_anggota: string;
  poin_didapat: number;
  keterangan: string;
}

/**
 * Menghitung distribusi poin penetapan PSDM (jenis_poin='penetapan_psdm') untuk
 * seluruh anggota tim ber-PRN (rekan non-PERISAI tidak menerima poin).
 */
export function buildPsdmPointsPlan(params: {
  poin: number;
  alasan: string;
  judulKompetisi: string;
  members: readonly PsdmMemberTarget[];
}): {
  status_poin: 'diberikan' | 'tidak_ada';
  entries: PlannedPsdmPointEntry[];
} {
  if (params.poin <= 0) {
    return { status_poin: 'tidak_ada', entries: [] };
  }

  const seen = new Set<string>();
  const entries: PlannedPsdmPointEntry[] = [];
  const keterangan = `Penetapan PSDM (${params.alasan}) — ${params.judulKompetisi}`;

  for (const m of params.members) {
    if (!m.id_perisai || seen.has(m.id_perisai)) continue;
    seen.add(m.id_perisai);
    entries.push({
      id_perisai: m.id_perisai,
      nama_anggota: m.nama_anggota,
      poin_didapat: params.poin,
      keterangan,
    });
  }

  return { status_poin: 'diberikan', entries };
}

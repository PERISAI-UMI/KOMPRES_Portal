import { describe, expect, it } from 'vitest';
import { buildPsdmPointsPlan, setCustomPointsSchema } from '@/features/psdm/schema';

describe('Penetapan poin khusus PSDM', () => {
  it('memvalidasi batas poin 0-100 dan alasan minimal 5 karakter', () => {
    expect(
      setCustomPointsSchema.safeParse({
        id_tahap: 12,
        poin: 15,
        alasan: 'Juara Harapan 1 tingkat nasional sesuai kesepakatan PSDM',
      }).success,
    ).toBe(true);

    expect(
      setCustomPointsSchema.safeParse({
        id_tahap: 12,
        poin: -5,
        alasan: 'Tidak valid negatif',
      }).success,
    ).toBe(false);

    expect(
      setCustomPointsSchema.safeParse({
        id_tahap: 12,
        poin: 10,
        alasan: 'oke',
      }).success,
    ).toBe(false);
  });

  it('membagikan poin penuh ke anggota ber-PRN dan melewati non-PERISAI', () => {
    const plan = buildPsdmPointsPlan({
      poin: 12,
      alasan: 'Juara Harapan 1 Nasional',
      judulKompetisi: 'LKTIN Nasional 2027',
      members: [
        { id_perisai: 'PRN0001', nama_anggota: 'Ketua', peran: 'Ketua Tim' },
        { id_perisai: 'PRN0002', nama_anggota: 'Anggota PRN', peran: 'Anggota' },
        { id_perisai: null, nama_anggota: 'Rekan Luar', peran: 'Anggota' },
      ],
    });

    expect(plan.status_poin).toBe('diberikan');
    expect(plan.entries).toHaveLength(2);
    expect(plan.entries[0]?.poin_didapat).toBe(12);
    expect(plan.entries[1]?.poin_didapat).toBe(12);
  });

  it('menandai status_poin tidak_ada saat PSDM menetapkan 0 poin', () => {
    const plan = buildPsdmPointsPlan({
      poin: 0,
      alasan: 'Tidak memenuhi kriteria poin tambahan',
      judulKompetisi: 'Lomba Lokal',
      members: [{ id_perisai: 'PRN0001', nama_anggota: 'Ketua', peran: 'Ketua Tim' }],
    });

    expect(plan.status_poin).toBe('tidak_ada');
    expect(plan.entries).toHaveLength(0);
  });
});

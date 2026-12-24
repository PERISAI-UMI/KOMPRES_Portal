import { describe, expect, it } from 'vitest';
import { BONUS_KETUA_TIM_POIN, capaianSchema } from '@/features/capaian/schema';
import { categorySchema } from '@/features/kompetisi/schema';

describe('Skema Master Data Kompres (1C)', () => {
  it('categorySchema memvalidasi kategori dan menolak nama terlalu pendek', () => {
    const ok = categorySchema.safeParse({
      nama_kategori: '  Karya Tulis Ilmiah  ',
      urutan: 1,
      is_utama: true,
      is_active: true,
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.nama_kategori).toBe('Karya Tulis Ilmiah');
    }

    const bad = categorySchema.safeParse({
      nama_kategori: 'A',
      urutan: 1,
      is_utama: false,
      is_active: true,
    });
    expect(bad.success).toBe(false);
  });

  it('capaianSchema menormalisasi kode menjadi kapital dan memvalidasi poin/PSDM', () => {
    expect(BONUS_KETUA_TIM_POIN).toBe(10);

    const normal = capaianSchema.safeParse({
      kode: 'juara_nasional',
      nama: 'Juara lomba tingkat nasional',
      tahap: 'pemenang',
      ditetapkan_psdm: false,
      poin: 25,
      sop_ref: 'C.6',
      is_v1: true,
      hanya_kategori_utama: false,
      urutan: 6,
      is_active: true,
    });
    expect(normal.success).toBe(true);
    if (normal.success) {
      expect(normal.data.kode).toBe('JUARA_NASIONAL');
    }

    // Capaian ditetapkan PSDM boleh poin null
    const psdm = capaianSchema.safeParse({
      kode: 'LAINNYA_PSDM',
      nama: 'Capaian lain, poin ditetapkan PSDM',
      tahap: 'pemenang',
      ditetapkan_psdm: true,
      poin: null,
      sop_ref: 'Pasal 7 ayat 3',
      is_v1: true,
      hanya_kategori_utama: false,
      urutan: 15,
      is_active: true,
    });
    expect(psdm.success).toBe(true);

    // Jika bukan ditetapkan PSDM, poin null harus ditolak
    const missingPoints = capaianSchema.safeParse({
      kode: 'CONTOH_KOSONG',
      nama: 'Capaian tanpa angka poin',
      tahap: 'submit',
      ditetapkan_psdm: false,
      poin: null,
      sop_ref: 'C.13',
      is_v1: true,
      hanya_kategori_utama: false,
      urutan: 13,
      is_active: true,
    });
    expect(missingPoints.success).toBe(false);

    // Kode dengan spasi/simbol ilegal ditolak
    const badCode = capaianSchema.safeParse({
      kode: 'JUARA 1!',
      nama: 'Juara 1',
      tahap: 'pemenang',
      ditetapkan_psdm: false,
      poin: 25,
      sop_ref: 'C.6',
      is_v1: true,
      hanya_kategori_utama: false,
      urutan: 1,
      is_active: true,
    });
    expect(badCode.success).toBe(false);
  });
});

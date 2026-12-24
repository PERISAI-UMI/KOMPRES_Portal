import { describe, expect, it } from 'vitest';
import {
  epochToWitaIsoDate,
  formatOpportunityWhatsAppText,
  opportunitySchema,
  slugifyCompetition,
  witaDateEndToEpoch,
} from '@/features/kompetisi/schema';

describe('Skema & utilitas Peluang Lomba (1D)', () => {
  it('opportunitySchema menerima input valid dan mengubah URL kosong menjadi null', () => {
    const res = opportunitySchema.safeParse({
      nama_kompetisi: 'LKTIN Nasional 2027',
      slug: '',
      penyelenggara: 'Universitas Hasanuddin',
      tipe: 'lomba',
      id_kategori: 1,
      tingkat: 'Nasional',
      jenis_peserta: null,
      deadline_date: '2027-02-20',
      tanggal_pelaksanaan: '',
      deskripsi: 'Lomba karya tulis ilmiah tingkat nasional untuk mahasiswa aktif S1.',
      link_pendaftaran: 'https://example.org/daftar',
      link_panduan: '',
      link_poster: '/api/berkas/abc-123',
      status: 'published',
    });

    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.link_panduan).toBeNull();
      expect(res.data.tanggal_pelaksanaan).toBeNull();
      expect(res.data.jenis_peserta).toBeNull();
      expect(res.data.link_poster).toBe('/api/berkas/abc-123');
    }
  });

  it('opportunitySchema menolak protokol URL berbahaya dan tipe di luar default open_decision', () => {
    const xssUrl = opportunitySchema.safeParse({
      nama_kompetisi: 'Lomba Uji',
      penyelenggara: 'Panitia Uji',
      tipe: 'lomba',
      id_kategori: 1,
      tingkat: 'Regional',
      deadline_date: '2027-02-20',
      deskripsi: 'Deskripsi lengkap minimal sepuluh karakter.',
      link_pendaftaran: 'javascript:alert(1)',
    });
    expect(xssUrl.success).toBe(false);

    const invalidTipe = opportunitySchema.safeParse({
      nama_kompetisi: 'Magang Uji',
      penyelenggara: 'Panitia Uji',
      tipe: 'magang',
      id_kategori: 1,
      tingkat: 'Nasional',
      deadline_date: '2027-02-20',
      deskripsi: 'Deskripsi lengkap minimal sepuluh karakter.',
    });
    expect(invalidTipe.success).toBe(false);
  });

  it('slugifyCompetition menghasilkan slug bersih dan aman URL', () => {
    expect(slugifyCompetition('LKTIN Nasional & Esai UI 2027!')).toBe(
      'lktin-nasional-esai-ui-2027',
    );
    expect(slugifyCompetition('   ')).toBe('peluang-lomba');
  });

  it('witaDateEndToEpoch dan epochToWitaIsoDate konsisten pada zona waktu WITA', () => {
    const epoch = witaDateEndToEpoch('2027-03-15');
    expect(epochToWitaIsoDate(epoch)).toBe('2027-03-15');
  });

  it('formatOpportunityWhatsAppText menyusun pesan siap kirim ke komunitas lomba', () => {
    const epoch = witaDateEndToEpoch('2027-03-15');
    const text = formatOpportunityWhatsAppText({
      nama_kompetisi: 'Lomba Debat Nasional 2027',
      penyelenggara: 'UMI Makassar',
      tingkat: 'Nasional',
      kategori: 'Debat',
      jenis_peserta: 'tim',
      deadline_pendaftaran: epoch,
      link_pendaftaran: 'https://example.org/daftar',
      portalDetailUrl: 'https://kompres.perisai.id/peluang/lomba-debat-nasional-2027',
    });

    expect(text).toContain('*Lomba Debat Nasional 2027*');
    expect(text).toContain('Penyelenggara: UMI Makassar');
    expect(text).toContain('Peserta: Tim');
    expect(text).toContain('15 Mar 2027 WITA');
    expect(text).toContain('https://example.org/daftar');
    expect(text).toContain('https://kompres.perisai.id/peluang/lomba-debat-nasional-2027');
  });
});

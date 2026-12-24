import { describe, expect, it } from 'vitest';
import {
  buildPrestasiPayload,
  computeHighestVerifiedStage,
  computeStagePointsPlan,
  isVerifierInvolved,
  suggestCapaianCode,
} from '@/features/verifikasi/rules';
import { verifyStageSchema } from '@/features/verifikasi/schema';

describe('Aturan verifikasi, poin, dan prestasi otomatis (1F)', () => {
  it('memblokir verifikator yang menjadi pelapor atau anggota tim', () => {
    expect(
      isVerifierInvolved({
        verifierPrn: 'PRN0001',
        idPelapor: 'PRN0001',
        memberPrns: ['PRN0002'],
      }),
    ).toBe(true);

    expect(
      isVerifierInvolved({
        verifierPrn: 'PRN0002',
        idPelapor: 'PRN0001',
        memberPrns: ['PRN0001', 'PRN0002', null],
      }),
    ).toBe(true);

    expect(
      isVerifierInvolved({
        verifierPrn: 'PRN0099',
        idPelapor: 'PRN0001',
        memberPrns: ['PRN0001', 'PRN0002', null],
      }),
    ).toBe(false);
  });

  it('memberi poin penuh ke tiap anggota tim ber-PRN, tidak ke non-PERISAI, dan bonus Ketua Tim +10 sekali saja', () => {
    const members = [
      { id_perisai: 'PRN0001', nama_anggota: 'Ketua Tim', peran: 'Ketua Tim' },
      { id_perisai: 'PRN0002', nama_anggota: 'Anggota PRN', peran: 'Anggota' },
      { id_perisai: null, nama_anggota: 'Rekan Non-PERISAI', peran: 'Anggota' },
    ];

    const firstStagePlan = computeStagePointsPlan({
      capaian: { id_capaian: 6, kode: 'JUARA_NASIONAL', nama: 'Juara Nasional', poin: 25 },
      jenisPeserta: 'tim',
      judulKompetisi: 'LKTIN UI 2027',
      members,
      alreadyHasTeamLeaderBonus: false,
    });

    expect(firstStagePlan.status_poin).toBe('diberikan');
    expect(firstStagePlan.entries).toHaveLength(3);
    expect(firstStagePlan.entries.filter((e) => e.jenis_poin === 'capaian')).toEqual([
      expect.objectContaining({ id_perisai: 'PRN0001', poin_didapat: 25 }),
      expect.objectContaining({ id_perisai: 'PRN0002', poin_didapat: 25 }),
    ]);
    expect(firstStagePlan.entries.filter((e) => e.jenis_poin === 'bonus_ketua_tim')).toEqual([
      expect.objectContaining({ id_perisai: 'PRN0001', poin_didapat: 10 }),
    ]);
    expect(firstStagePlan.totalPoinDibagikan).toBe(60);

    // Tahap kedua pada lomba yang sama: bonus Ketua Tim tidak diberikan lagi
    const secondStagePlan = computeStagePointsPlan({
      capaian: { id_capaian: 4, kode: 'DELEGASI', nama: 'Lolos Delegasi', poin: 30 },
      jenisPeserta: 'tim',
      judulKompetisi: 'LKTIN UI 2027',
      members,
      alreadyHasTeamLeaderBonus: true,
    });
    expect(secondStagePlan.entries.filter((e) => e.jenis_poin === 'bonus_ketua_tim')).toHaveLength(
      0,
    );
    expect(secondStagePlan.totalPoinDibagikan).toBe(60);

    // Lomba individu tidak pernah mendapat bonus Ketua Tim
    const individuPlan = computeStagePointsPlan({
      capaian: { id_capaian: 6, kode: 'JUARA_NASIONAL', nama: 'Juara Nasional', poin: 25 },
      jenisPeserta: 'individu',
      judulKompetisi: 'Esai Nasional',
      members: [{ id_perisai: 'PRN0001', nama_anggota: 'Ketua Tim', peran: 'Ketua Tim' }],
      alreadyHasTeamLeaderBonus: false,
    });
    expect(individuPlan.entries).toHaveLength(1);
    expect(individuPlan.totalPoinDibagikan).toBe(25);
  });

  it('menghasilkan status menunggu_penetapan untuk LAINNYA_PSDM dan tidak_ada untuk TANPA_POIN', () => {
    const psdmPlan = computeStagePointsPlan({
      capaian: {
        id_capaian: 15,
        kode: 'LAINNYA_PSDM',
        nama: 'Capaian lain, poin ditetapkan PSDM',
        poin: null,
      },
      jenisPeserta: 'individu',
      judulKompetisi: 'Lomba Khusus',
      members: [{ id_perisai: 'PRN0001', nama_anggota: 'Pelapor', peran: 'Ketua Tim' }],
      alreadyHasTeamLeaderBonus: false,
    });
    expect(psdmPlan.status_poin).toBe('menunggu_penetapan');
    expect(psdmPlan.entries).toHaveLength(0);

    const zeroPlan = computeStagePointsPlan({
      capaian: { id_capaian: 16, kode: 'TANPA_POIN', nama: 'Tanpa poin', poin: 0 },
      jenisPeserta: 'individu',
      judulKompetisi: 'Lomba Lokal',
      members: [{ id_perisai: 'PRN0001', nama_anggota: 'Pelapor', peran: 'Ketua Tim' }],
      alreadyHasTeamLeaderBonus: false,
    });
    expect(zeroPlan.status_poin).toBe('tidak_ada');
    expect(zeroPlan.entries).toHaveLength(0);
  });

  it('suggestCapaianCode menyarankan kode SOP yang sesuai termasuk juara harapan ke LAINNYA_PSDM', () => {
    expect(
      suggestCapaianCode({
        tahap: 'pemenang',
        tingkat: 'Internasional',
        kodePeringkat: 'juara_1',
        isKategoriUtama: true,
      }),
    ).toBe('INTL_JUARA');

    expect(
      suggestCapaianCode({
        tahap: 'pemenang',
        tingkat: 'Nasional',
        kodePeringkat: 'juara_harapan',
        isKategoriUtama: true,
      }),
    ).toBe('LAINNYA_PSDM');

    expect(
      suggestCapaianCode({
        tahap: 'pemenang',
        tingkat: 'Nasional',
        kodePeringkat: 'juara_1',
        isKategoriUtama: false,
      }),
    ).toBe('LUAR_BIDANG_UTAMA');

    expect(
      suggestCapaianCode({
        tahap: 'submit',
        tingkat: 'Universitas',
        kodePeringkat: null,
        isKategoriUtama: true,
      }),
    ).toBe('TANPA_POIN');
  });

  it('buildPrestasiPayload memetakan T_Prestasi dan memilih pemilik ber-PRN dengan benar', () => {
    const payload = buildPrestasiPayload({
      id_partisipasi: 42,
      judul_kompetisi: 'Debat Nasional 2027',
      judul_karya: 'Mosi Pendidikan Digital',
      kategori: 'Debat',
      tingkat: 'Nasional',
      penyelenggara: 'Kemendikbudristek',
      label_peringkat: 'Juara 1',
      tanggal: '2027-04-12',
      members: [
        { id_perisai: null, nama_anggota: 'Ketua Non-PERISAI', peran: 'Ketua Tim' },
        { id_perisai: 'PRN0007', nama_anggota: 'Anggota PERISAI', peran: 'Anggota' },
      ],
      berkas: [
        { jenis_berkas: 'sertifikat', url: '/api/berkas/cert-1' },
        { jenis_berkas: 'dokumentasi', url: '/api/berkas/doc-1' },
        { jenis_berkas: 'dokumentasi', url: '/api/berkas/doc-2' },
      ],
    });

    expect(payload).toMatchObject({
      id_perisai: 'PRN0007',
      nama_kompetisi: 'Debat Nasional 2027',
      peringkat: 'Juara 1',
      tahun: 2027,
      link_sertifikat: '/api/berkas/cert-1',
      foto_dokumentasi: '/api/berkas/doc-1',
      id_partisipasi: 42,
    });
    expect(payload?.anggota).toHaveLength(2);

    // Jika tidak ada anggota ber-PRN sama sekali, jangan buat T_Prestasi
    const noPrn = buildPrestasiPayload({
      id_partisipasi: 43,
      judul_kompetisi: 'Tanpa PRN',
      judul_karya: null,
      kategori: 'Poster',
      tingkat: 'Regional',
      penyelenggara: null,
      label_peringkat: 'Juara 2',
      tanggal: '2027-04-12',
      members: [{ id_perisai: null, nama_anggota: 'Luar', peran: 'Ketua Tim' }],
      berkas: [],
    });
    expect(noPrn).toBeNull();
  });

  it('computeHighestVerifiedStage hanya menghitung tahap terverifikasi dan turun saat dicabut', () => {
    expect(
      computeHighestVerifiedStage([
        { tahap: 'submit', status_verifikasi: 'terverifikasi' },
        { tahap: 'finalis', status_verifikasi: 'terverifikasi' },
        { tahap: 'pemenang', status_verifikasi: 'menunggu' },
      ]),
    ).toBe('finalis');

    // Setelah finalis ditolak/dicabut, tahap tertinggi turun ke submit
    expect(
      computeHighestVerifiedStage([
        { tahap: 'submit', status_verifikasi: 'terverifikasi' },
        { tahap: 'finalis', status_verifikasi: 'ditolak' },
      ]),
    ).toBe('submit');

    expect(
      computeHighestVerifiedStage([{ tahap: 'submit', status_verifikasi: 'ditolak' }]),
    ).toBeNull();
  });

  it('verifyStageSchema mewajibkan capaian saat setuju dan catatan >= 10 karakter saat tolak', () => {
    expect(
      verifyStageSchema.safeParse({
        id_tahap: 1,
        keputusan: 'setujui',
        id_capaian: null,
      }).success,
    ).toBe(false);

    expect(
      verifyStageSchema.safeParse({
        id_tahap: 1,
        keputusan: 'tolak',
        catatan_verifikasi: 'Kurang',
      }).success,
    ).toBe(false);

    expect(
      verifyStageSchema.safeParse({
        id_tahap: 1,
        keputusan: 'tolak',
        catatan_verifikasi: 'Sertifikat terpotong, silakan unggah ulang versi penuh.',
      }).success,
    ).toBe(true);
  });
});

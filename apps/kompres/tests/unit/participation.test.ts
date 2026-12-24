import { describe, expect, it } from 'vitest';
import {
  createParticipationSchema,
  getStageFileRequirements,
  validateStageFiles,
} from '@/features/partisipasi/schema';

describe('Validasi partisipasi & berkas wajib per tahap (1E)', () => {
  it('getStageFileRequirements mewajibkan pamflet jika submit tanpa id_kompetisi', () => {
    expect(getStageFileRequirements('submit', false)).toEqual({
      required: ['bukti_submit', 'pamflet'],
      optional: [],
    });
    expect(getStageFileRequirements('submit', true)).toEqual({
      required: ['bukti_submit'],
      optional: ['pamflet'],
    });
    expect(getStageFileRequirements('finalis', false)).toEqual({
      required: ['bukti_finalis'],
      optional: [],
    });
    expect(getStageFileRequirements('pemenang', true)).toEqual({
      required: ['sertifikat', 'dokumentasi'],
      optional: ['karya'],
    });
  });

  it('validateStageFiles menolak tahap pemenang tanpa sertifikat dengan pesan exact spec', () => {
    const res = validateStageFiles({
      tahap: 'pemenang',
      hasKompetisi: true,
      files: [{ id_media: 'm1', jenis_berkas: 'dokumentasi' }],
    });
    expect(res).toEqual({
      ok: false,
      error: 'Sertifikat wajib diunggah untuk tahap pemenang.',
    });
  });

  it('validateStageFiles membatasi dokumentasi maksimal 5 berkas', () => {
    const sixDocs = Array.from({ length: 6 }, (_, i) => ({
      id_media: `doc-${i}`,
      jenis_berkas: 'dokumentasi' as const,
    }));
    const res = validateStageFiles({
      tahap: 'pemenang',
      hasKompetisi: true,
      files: [{ id_media: 'cert-1', jenis_berkas: 'sertifikat' }, ...sixDocs],
    });
    expect(res.ok).toBe(false);
  });

  it('createParticipationSchema menerima laporan langsung dari tahap pemenang dan tim dengan non-PERISAI', () => {
    const ok = createParticipationSchema.safeParse({
      id_kompetisi: null,
      judul_kompetisi: 'LKTIN Nasional UI 2027',
      penyelenggara: 'Universitas Indonesia',
      id_kategori: 1,
      tingkat: 'Nasional',
      jenis_peserta: 'tim',
      anggota: [
        { id_perisai: 'prn0101', nama_anggota: 'Ahmad Fauzan' },
        { id_perisai: null, nama_anggota: 'Budi (Non-PERISAI)' },
      ],
      tahap: 'pemenang',
      tanggal: '2027-02-15',
      kode_peringkat: 'juara_1',
      label_peringkat: 'Juara 1',
      berkas: [
        { id_media: 'm-cert', jenis_berkas: 'sertifikat' },
        { id_media: 'm-doc-1', jenis_berkas: 'dokumentasi' },
      ],
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.anggota[0]?.id_perisai).toBe('PRN0101');
      expect(ok.data.anggota[1]?.id_perisai).toBeNull();
    }
  });

  it('createParticipationSchema menolak tim tanpa rekan dan manual tanpa kategori', () => {
    const emptyTeam = createParticipationSchema.safeParse({
      judul_kompetisi: 'Debat Nasional',
      id_kategori: 2,
      tingkat: 'Nasional',
      jenis_peserta: 'tim',
      anggota: [],
      tahap: 'finalis',
      tanggal: '2027-02-15',
      berkas: [{ id_media: 'm-fin', jenis_berkas: 'bukti_finalis' }],
    });
    expect(emptyTeam.success).toBe(false);

    const noCategory = createParticipationSchema.safeParse({
      judul_kompetisi: 'Lomba Tanpa Kategori',
      id_kategori: null,
      kategori_lain: '',
      tingkat: 'Regional',
      jenis_peserta: 'individu',
      tahap: 'finalis',
      tanggal: '2027-02-15',
      berkas: [{ id_media: 'm-fin', jenis_berkas: 'bukti_finalis' }],
    });
    expect(noCategory.success).toBe(false);
  });
});

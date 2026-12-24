import { describe, expect, it } from 'vitest';
import {
  TREATMENT_SANCTION_POINTS,
  computeMonevIndicator,
  computeRaporJenis,
  evaluateTreatmentOutcome,
} from '@/features/monev/schema';
import { checkSopH14Warning } from '@/features/mentoring/schema';
import { assignPjSchema } from '@/features/pj/schema';

describe('Fase 2: Monev, Rapor Merah (0-1 lomba), & Treatment H+14', () => {
  it('menentukan indikator Merah untuk 0 dan 1 lomba, Kuning untuk 2, Hijau untuk >= 3', () => {
    expect(computeMonevIndicator(0)).toBe('merah');
    expect(computeMonevIndicator(1)).toBe('merah');
    expect(computeMonevIndicator(2)).toBe('kuning');
    expect(computeMonevIndicator(3)).toBe('hijau');
    expect(computeMonevIndicator(5)).toBe('hijau');
  });

  it('membedakan jenis rapor 0 lomba (nihil_partisipasi) dan 1 lomba (belum_capai_target)', () => {
    expect(computeRaporJenis(0)).toBe('nihil_partisipasi');
    expect(computeRaporJenis(1)).toBe('belum_capai_target');
  });

  it('meluluskan Treatment H+14 tanpa sanksi bila ada pembaruan lomba baru', () => {
    const start = 1_760_000_000;
    const deadline = start + 14 * 86_400;
    const res = evaluateTreatmentOutcome({
      jumlahLombaAwal: 1,
      jumlahLombaTerakhir: 2,
      lombaBaruSelamaTreatment: 1,
      tenggatEpoch: deadline,
      nowEpoch: start + 5 * 86_400,
    });
    expect(res.hasil).toBe('lulus_treatment');
    expect(res.poinSanksi).toBe(0);
    expect(res.isOverdue).toBe(false);
  });

  it('menerapkan sanksi otomatis -25 poin bila lewat H+14 tanpa lomba baru', () => {
    const start = 1_760_000_000;
    const deadline = start + 14 * 86_400;
    const res = evaluateTreatmentOutcome({
      jumlahLombaAwal: 0,
      jumlahLombaTerakhir: 0,
      lombaBaruSelamaTreatment: 0,
      tenggatEpoch: deadline,
      nowEpoch: deadline + 60,
    });
    expect(res.hasil).toBe('gagal_treatment');
    expect(res.poinSanksi).toBe(TREATMENT_SANCTION_POINTS);
    expect(res.poinSanksi).toBe(-25);
    expect(res.isOverdue).toBe(true);
  });

  it('menghitung sisa hari dengan benar selama masih dalam masa Treatment', () => {
    const start = 1_760_000_000;
    const deadline = start + 14 * 86_400;
    const res = evaluateTreatmentOutcome({
      jumlahLombaAwal: 1,
      jumlahLombaTerakhir: 1,
      lombaBaruSelamaTreatment: 0,
      tenggatEpoch: deadline,
      nowEpoch: start + 4 * 86_400,
    });
    expect(res.hasil).toBe('dalam_treatment');
    expect(res.poinSanksi).toBe(0);
    expect(res.sisaHari).toBe(10);
  });
});

describe('Fase 2: Mentoring SOP H-14 & PJ Departemen', () => {
  it('memberi peringatan SOP Kompres F bila permintaan mentor kurang dari 14 hari sebelum submit', () => {
    const nowEpoch = Math.floor(Date.UTC(2026, 11, 25, 4, 0, 0) / 1000);
    expect(checkSopH14Warning('2027-01-01', nowEpoch).isLate).toBe(true);
    expect(checkSopH14Warning('2027-01-20', nowEpoch).isLate).toBe(false);
  });

  it('memvalidasi penugasan PJ untuk departemen maupun Trisula', () => {
    expect(
      assignPjSchema.safeParse({
        id_perisai: 'PRNTEST1',
        target_type: 'departemen',
        id_departemen: 3,
      }).success,
    ).toBe(true);

    expect(
      assignPjSchema.safeParse({
        id_perisai: 'PRNTEST1',
        target_type: 'trisula',
        trisula: 'Trisula — Sekretaris Umum',
      }).success,
    ).toBe(true);

    expect(
      assignPjSchema.safeParse({
        id_perisai: 'PRNTEST1',
        target_type: 'departemen',
        id_departemen: null,
      }).success,
    ).toBe(false);
  });
});

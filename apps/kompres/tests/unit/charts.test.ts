import { describe, expect, it } from 'vitest';
import {
  buildRecentMonthBuckets,
  computeSharePercent,
  epochToWitaMonthKey,
} from '@/lib/charts';
import { aggregateMonthlyPointsTrend } from '@/features/poin/queries';

describe('Utilitas grafik & agregasi tren bulanan', () => {
  it('membangun 6 bucket bulan terakhir berurutan pada zona WITA', () => {
    // 2026-12-20 12:00 WITA
    const asOf = Math.floor(Date.parse('2026-12-20T12:00:00+08:00') / 1000);
    const buckets = buildRecentMonthBuckets(asOf, 6);
    expect(buckets).toHaveLength(6);
    expect(buckets.map((b) => b.key)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(buckets.map((b) => b.label)).toEqual(['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']);
  });

  it('menangani pergantian tahun saat membangun 6 bucket bulan', () => {
    const asOf = Math.floor(Date.parse('2027-02-15T09:00:00+08:00') / 1000);
    const buckets = buildRecentMonthBuckets(asOf, 6);
    expect(buckets.map((b) => b.key)).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });

  it('mengagregasi riwayat poin ke seri Lomba vs Kegiatan/PDH per bulan', () => {
    const asOf = Math.floor(Date.parse('2026-12-20T12:00:00+08:00') / 1000);
    const novTs = Math.floor(Date.parse('2026-11-10T10:00:00+08:00') / 1000);
    const decTs = Math.floor(Date.parse('2026-12-05T10:00:00+08:00') / 1000);

    const trend = aggregateMonthlyPointsTrend(
      [
        { id: '1', source: 'Lomba', description: 'Juara 1', detail: 'Pemenang', points: 25, timestamp: decTs },
        { id: '2', source: 'Lomba', description: 'Ketua Tim', detail: 'Bonus', points: 10, timestamp: decTs },
        { id: '3', source: 'Kegiatan', description: 'Rapat', detail: 'Hadir', points: 5, timestamp: decTs },
        { id: '4', source: 'PDH', description: 'PDH', detail: 'Tepat', points: 3, timestamp: novTs },
        { id: '5', source: 'PDH', description: 'Potongan', detail: 'Telat', points: -2, timestamp: decTs },
      ],
      asOf,
    );

    const nov = trend.find((m) => m.key === '2026-11');
    const dec = trend.find((m) => m.key === '2026-12');
    expect(nov).toEqual({ key: '2026-11', label: 'Nov', lomba: 0, lainnya: 3 });
    expect(dec).toEqual({ key: '2026-12', label: 'Des', lomba: 35, lainnya: 5 });
    expect(epochToWitaMonthKey(decTs)).toBe('2026-12');
    expect(computeSharePercent(35, 43)).toBe(81);
    expect(computeSharePercent(0, 0)).toBe(0);
  });
});

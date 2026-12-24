import { describe, expect, it } from 'vitest';
import {
  computeLeaderboardRank,
  mergeAndSortPointsLedger,
  type LedgerEntry,
} from '@/features/poin/schema';

describe('Kalkulasi peringkat & buku besar poin gabungan (1G)', () => {
  it('computeLeaderboardRank menghitung peringkat menurun dengan tie-handling standar (1, 2, 2, 4)', () => {
    const scores = [
      { id_perisai: 'PRN0001', total: 50 },
      { id_perisai: 'PRN0002', total: 80 },
      { id_perisai: 'PRN0003', total: 50 },
      { id_perisai: 'PRN0004', total: 20 },
    ];

    expect(computeLeaderboardRank(scores, 'PRN0002')).toEqual({ rank: 1, totalRanked: 4 });
    expect(computeLeaderboardRank(scores, 'PRN0001')).toEqual({ rank: 2, totalRanked: 4 });
    expect(computeLeaderboardRank(scores, 'PRN0003')).toEqual({ rank: 2, totalRanked: 4 });
    expect(computeLeaderboardRank(scores, 'PRN0004')).toEqual({ rank: 4, totalRanked: 4 });
    expect(computeLeaderboardRank(scores, 'PRN9999')).toEqual({ rank: null, totalRanked: 4 });
  });

  it('mergeAndSortPointsLedger menggabungkan 3 sumber urut terbaru dan mendukung filter sumber', () => {
    const entries: LedgerEntry[] = [
      {
        id: 'k1',
        source: 'Kegiatan',
        description: 'Rapat Kerja',
        detail: 'HADIR',
        points: 10,
        timestamp: 1000,
      },
      {
        id: 'l1',
        source: 'Lomba',
        description: 'Juara Nasional — LKTIN',
        detail: 'Capaian lomba (Pemenang)',
        points: 25,
        timestamp: 3000,
      },
      {
        id: 'p1',
        source: 'PDH',
        description: 'PDH Rabu',
        detail: 'DITERIMA',
        points: 5,
        timestamp: 2000,
      },
    ];

    const all = mergeAndSortPointsLedger(entries);
    expect(all.map((e) => e.id)).toEqual(['l1', 'p1', 'k1']);

    const lombaOnly = mergeAndSortPointsLedger(entries, 'Lomba');
    expect(lombaOnly.map((e) => e.id)).toEqual(['l1']);
  });
});

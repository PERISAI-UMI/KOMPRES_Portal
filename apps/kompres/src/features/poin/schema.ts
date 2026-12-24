import type { PointSource } from '@/components/ui/points-ledger-row';

export const POINT_SOURCES: readonly PointSource[] = ['Lomba', 'Kegiatan', 'PDH'];

export const JENIS_POIN_LABELS: Record<string, string> = {
  capaian: 'Capaian lomba',
  bonus_ketua_tim: 'Bonus Ketua Tim',
  penetapan_psdm: 'Penetapan PSDM',
};

export interface LedgerEntry {
  id: string;
  source: PointSource;
  description: string;
  detail: string | null;
  points: number;
  timestamp: number;
}

export interface MemberScore {
  id_perisai: string;
  total: number;
}

/**
 * Menghitung peringkat (standard competition ranking: 1, 2, 2, 4)
 * berdasarkan total poin gabungan periode aktif (menurun).
 */
export function computeLeaderboardRank(
  scores: readonly MemberScore[],
  targetPrn: string,
): { rank: number | null; totalRanked: number } {
  const sorted = [...scores].sort((a, b) => b.total - a.total);
  let currentRank = 0;
  let lastScore: number | null = null;

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    if (!item) continue;
    if (lastScore === null || item.total < lastScore) {
      currentRank = i + 1;
      lastScore = item.total;
    }
    if (item.id_perisai === targetPrn) {
      return { rank: currentRank, totalRanked: sorted.length };
    }
  }

  return { rank: null, totalRanked: sorted.length };
}

export function mergeAndSortPointsLedger(
  entries: readonly LedgerEntry[],
  filterSource?: PointSource,
): LedgerEntry[] {
  const filtered = filterSource
    ? entries.filter((item) => item.source === filterSource)
    : [...entries];
  return filtered.sort((a, b) => b.timestamp - a.timestamp);
}

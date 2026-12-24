import { formatInTimeZone } from 'date-fns-tz';
import { TIMEZONE } from './time';

const ID_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export interface MonthBucket {
  /** Format YYYY-MM (WITA) */
  key: string;
  /** Label singkat bahasa Indonesia (mis. 'Des') */
  label: string;
  /** Epoch detik awal bulan (00:00:00 WITA) */
  startEpoch: number;
}

/**
 * Membangun N bulan terakhir (urut lama → terbaru) pada zona waktu WITA.
 */
export function buildRecentMonthBuckets(asOfEpoch: number, count = 6): MonthBucket[] {
  const safeCount = Math.max(1, Math.min(12, Math.floor(count)));
  const currentYm = formatInTimeZone(new Date(asOfEpoch * 1000), TIMEZONE, 'yyyy-MM');
  const [yearStr, monthStr] = currentYm.split('-');
  const baseYear = Number.parseInt(yearStr ?? '2026', 10);
  const baseMonthIdx = (Number.parseInt(monthStr ?? '1', 10) || 1) - 1;

  const buckets: MonthBucket[] = [];
  for (let i = safeCount - 1; i >= 0; i--) {
    const totalMonths = baseYear * 12 + baseMonthIdx - i;
    const year = Math.floor(totalMonths / 12);
    const monthIdx = ((totalMonths % 12) + 12) % 12;
    const mm = String(monthIdx + 1).padStart(2, '0');
    const key = `${year}-${mm}`;
    const startEpoch = Math.floor(Date.parse(`${key}-01T00:00:00+08:00`) / 1000);
    buckets.push({
      key,
      label: ID_MONTH_SHORT[monthIdx] ?? mm,
      startEpoch,
    });
  }

  return buckets;
}

export function epochToWitaMonthKey(epochSeconds: number): string {
  return formatInTimeZone(new Date(epochSeconds * 1000), TIMEZONE, 'yyyy-MM');
}

export function computeSharePercent(value: number, total: number): number {
  if (total <= 0 || value <= 0) return 0;
  return Math.round((value / total) * 100);
}

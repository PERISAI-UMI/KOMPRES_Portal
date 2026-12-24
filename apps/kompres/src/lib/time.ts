import { id as localeId } from 'date-fns/locale';
import { formatInTimeZone } from 'date-fns-tz';

export const TIMEZONE = 'Asia/Makassar'; // WITA

export function formatWita(epochSeconds: number, pattern = 'd MMM yyyy, HH:mm'): string {
  return formatInTimeZone(new Date(epochSeconds * 1000), TIMEZONE, pattern, {
    locale: localeId,
  });
}

export function formatWitaDate(epochSeconds: number): string {
  return formatWita(epochSeconds, 'd MMM yyyy');
}

export function getTodayWitaIso(): string {
  return formatInTimeZone(new Date(), TIMEZONE, 'yyyy-MM-dd');
}

/** Format string YYYY-MM-DD (seperti T_Partisipasi_Tahap.tanggal) ke tampilan lokal Indonesia. */
export function formatIsoDateId(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 4, 0, 0));
  return formatInTimeZone(date, TIMEZONE, 'd MMM yyyy', { locale: localeId });
}

export interface DeadlineInfo {
  text: string;
  isOpen: boolean;
  isUrgent: boolean;
}

/**
 * Menghitung sisa waktu pendaftaran terhadap waktu sekarang (WITA).
 * Status buka/tutup dihitung saat dibaca (business_rules.opportunity_sharing.open_status).
 */
export function formatDeadlineRemaining(
  deadlineEpoch: number | null | undefined,
  nowEpoch = Math.floor(Date.now() / 1000),
): DeadlineInfo {
  if (deadlineEpoch === null || deadlineEpoch === undefined) {
    return { text: 'Tenggat belum ditentukan', isOpen: true, isUrgent: false };
  }

  const diffSeconds = deadlineEpoch - nowEpoch;
  if (diffSeconds < 0) {
    return { text: 'Ditutup', isOpen: false, isUrgent: false };
  }

  const days = Math.floor(diffSeconds / 86_400);
  if (days === 0) {
    return { text: 'Hari ini', isOpen: true, isUrgent: true };
  }
  if (days === 1) {
    return { text: '1 hari lagi', isOpen: true, isUrgent: true };
  }
  return {
    text: `${days} hari lagi`,
    isOpen: true,
    isUrgent: days <= 7,
  };
}

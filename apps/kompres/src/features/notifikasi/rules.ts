import { formatInTimeZone } from 'date-fns-tz';
import { TIMEZONE } from '@/lib/time';

export const DEFAULT_MAIL_DAILY_CAP = 90;
/** Sisa jatah harian yang disisakan khusus untuk notifikasi penting (prioritas 1–2). */
export const IMPORTANT_MAIL_RESERVE = 40;
export const MAX_MAIL_ATTEMPTS = 3;

export function getMailDailyCap(): number {
  const raw = Number.parseInt(process.env.MAIL_DAILY_CAP?.trim() || '', 10);
  if (Number.isFinite(raw) && raw > 0) return raw;
  return DEFAULT_MAIL_DAILY_CAP;
}

/** Jam tenang WITA (21.00–07.00): pengingat/pesan massal (prioritas >= 5) ditahan. */
export function isQuietHoursWita(nowEpoch: number): boolean {
  const hourStr = formatInTimeZone(new Date(nowEpoch * 1000), TIMEZONE, 'H');
  const hour = Number.parseInt(hourStr, 10);
  return hour >= 21 || hour < 7;
}

export function getStartOfTodayWitaEpoch(nowEpoch: number): number {
  const dateStr = formatInTimeZone(new Date(nowEpoch * 1000), TIMEZONE, 'yyyy-MM-dd');
  return Math.floor(Date.parse(`${dateStr}T00:00:00+08:00`) / 1000);
}

export type EmailThrottleDecision =
  | { send: true }
  | {
      send: false;
      reason: 'daily_cap_reached' | 'mass_mail_throttled' | 'quiet_hours';
    };

/**
 * Menentukan apakah satu email di antrean boleh dikirim sekarang berdasarkan:
 * - Batas harian MAIL_DAILY_CAP (default 90 untuk Resend, 400 untuk SMTP)
 * - Prioritas 1-2 (tanda terima & hasil verifikasi) didahulukan; pesan massal ditahan mendekati batas
 * - Quiet hours 21.00-07.00 WITA untuk pengingat / pesan massal (prioritas >= 5)
 */
export function canSendEmailNow(params: {
  prioritas: number;
  sentToday: number;
  dailyCap: number;
  nowEpoch: number;
}): EmailThrottleDecision {
  if (params.sentToday >= params.dailyCap) {
    return { send: false, reason: 'daily_cap_reached' };
  }

  const isImportant = params.prioritas <= 2;
  const massLimit = Math.max(0, params.dailyCap - IMPORTANT_MAIL_RESERVE);
  if (!isImportant && params.sentToday >= massLimit) {
    return { send: false, reason: 'mass_mail_throttled' };
  }

  if (params.prioritas >= 5 && isQuietHoursWita(params.nowEpoch)) {
    return { send: false, reason: 'quiet_hours' };
  }

  return { send: true };
}

/** Jeda percobaan ulang bertahap: gagal ke-1 → 5 menit, gagal ke-2 → 30 menit. */
export function computeRetryDelaySeconds(failedAttemptNumber: number): number {
  if (failedAttemptNumber <= 1) return 5 * 60;
  return 30 * 60;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(email: string): boolean {
  return SIMPLE_EMAIL_RE.test(email.trim());
}

/** Parse daftar alamat email luar (dipisah koma atau baris baru) dan buang duplikat. */
export function parseExternalEmailList(raw: string): {
  valid: string[];
  invalid: string[];
} {
  const parts = raw
    .split(/[\n,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const validSet = new Set<string>();
  const invalid: string[] = [];

  for (const part of parts) {
    if (isValidEmailAddress(part)) {
      validSet.add(part);
    } else {
      invalid.push(part);
    }
  }

  return { valid: Array.from(validSet), invalid };
}

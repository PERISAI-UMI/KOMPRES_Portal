import { describe, expect, it } from 'vitest';
import {
  VERIFICATION_STATUS_META,
  formatSignedPoints,
  resolvePodiumStages,
} from '@/components/ui';
import { formatDeadlineRemaining, formatIsoDateId } from '@/lib/time';

describe('Komponen UI & utilitas tampilan', () => {
  it('resolvePodiumStages menyusun 3 anak tangga naik secara berurutan', () => {
    const steps = resolvePodiumStages([
      { tahap: 'finalis', status_verifikasi: 'terverifikasi' },
      { tahap: 'pemenang', status_verifikasi: 'menunggu', label_peringkat: 'Juara 1' },
    ]);

    expect(steps.map((s) => s.key)).toEqual(['submit', 'finalis', 'pemenang']);
    expect(steps[0]).toMatchObject({ status: 'belum', statusText: 'Belum dilaporkan' });
    expect(steps[1]).toMatchObject({ status: 'terverifikasi', statusText: 'Terverifikasi' });
    expect(steps[2]).toMatchObject({
      status: 'menunggu',
      statusText: 'Menunggu',
      detail: 'Juara 1',
    });
  });

  it('StatusBadge menunggu tidak memakai warna kuning (accent)', () => {
    expect(VERIFICATION_STATUS_META.menunggu.className).not.toContain('accent');
    expect(VERIFICATION_STATUS_META.terverifikasi.className).toContain('accent');
    expect(VERIFICATION_STATUS_META.ditolak.className).toContain('danger');
  });

  it('formatSignedPoints memberi tanda + pada poin positif', () => {
    expect(formatSignedPoints(25)).toBe('+25');
    expect(formatSignedPoints(-5)).toBe('-5');
    expect(formatSignedPoints(0)).toBe('0');
  });

  it('formatDeadlineRemaining menghitung status buka/tutup dalam teks Indonesia', () => {
    const now = 1_797_600_000;
    expect(formatDeadlineRemaining(now - 60, now)).toEqual({
      text: 'Ditutup',
      isOpen: false,
      isUrgent: false,
    });
    expect(formatDeadlineRemaining(now + 3600, now)).toEqual({
      text: 'Hari ini',
      isOpen: true,
      isUrgent: true,
    });
    expect(formatDeadlineRemaining(now + 86_400 * 3 + 100, now)).toEqual({
      text: '3 hari lagi',
      isOpen: true,
      isUrgent: true,
    });
    expect(formatDeadlineRemaining(now + 86_400 * 14 + 100, now)).toEqual({
      text: '14 hari lagi',
      isOpen: true,
      isUrgent: false,
    });
    expect(formatDeadlineRemaining(null, now)).toEqual({
      text: 'Tenggat belum ditentukan',
      isOpen: true,
      isUrgent: false,
    });
  });

  it('formatIsoDateId memformat YYYY-MM-DD ke bahasa Indonesia', () => {
    expect(formatIsoDateId('2026-12-19')).toBe('19 Des 2026');
  });
});

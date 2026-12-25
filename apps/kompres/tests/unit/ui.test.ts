import { describe, expect, it } from 'vitest';
import {
  VERIFICATION_STATUS_META,
  buildPageNumbers,
  formatSignedPoints,
  paginateItems,
  resolvePageHref,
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

  it('paginateItems memotong array 10 per halaman dan melakukan clamp halaman keluar batas', () => {
    const items = Array.from({ length: 42 }, (_, i) => i + 1);
    const p1 = paginateItems(items, 1, 10);
    expect(p1.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(p1.totalPages).toBe(5);
    expect(p1.startIndex).toBe(1);
    expect(p1.endIndex).toBe(10);

    const pLast = paginateItems(items, 99, 10);
    expect(pLast.page).toBe(5);
    expect(pLast.items).toEqual([41, 42]);
    expect(pLast.startIndex).toBe(41);
    expect(pLast.endIndex).toBe(42);

    const empty = paginateItems([], 1, 10);
    expect(empty.totalPages).toBe(1);
    expect(empty.startIndex).toBe(0);
    expect(empty.endIndex).toBe(0);
  });

  it('buildPageNumbers menampilkan elipsis rapi saat halaman lebih dari 7', () => {
    expect(buildPageNumbers(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPageNumbers(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
    expect(buildPageNumbers(1, 10)).toEqual([1, 2, 'ellipsis', 10]);
  });

  it('resolvePageHref menghasilkan URL serializable untuk Client Component', () => {
    expect(resolvePageHref('/poin?halaman=__PAGE__', 3)).toBe('/poin?halaman=3');
  });
});

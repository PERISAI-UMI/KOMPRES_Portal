import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAIL_DAILY_CAP,
  IMPORTANT_MAIL_RESERVE,
  canSendEmailNow,
  computeRetryDelaySeconds,
  isQuietHoursWita,
  parseExternalEmailList,
} from '@/features/notifikasi/rules';
import { composeNotificationSchema } from '@/features/notifikasi/schema';
import {
  EMAIL_SECURITY_FOOTER,
  buildNotificationEmail,
  formatEmailSubject,
} from '@/lib/mail/template';

describe('Aturan notifikasi outbox, batas harian, dan template email (1H)', () => {
  it('pesan massal (prioritas >= 3) berhenti saat mendekati MAIL_DAILY_CAP (default 90 Resend), tetapi prioritas 1-2 tetap terkirim', () => {
    const noonWita = Math.floor(Date.parse('2026-12-20T12:00:00+08:00') / 1000);
    const cap = DEFAULT_MAIL_DAILY_CAP; // 90
    const nearCap = cap - IMPORTANT_MAIL_RESERVE; // 50

    // Pesan massal ditahan pada 50/90
    expect(
      canSendEmailNow({
        prioritas: 5,
        sentToday: nearCap,
        dailyCap: cap,
        nowEpoch: noonWita,
      }),
    ).toEqual({ send: false, reason: 'mass_mail_throttled' });

    // Notifikasi penting (prioritas 1) tetap boleh terkirim pada 50/90
    expect(
      canSendEmailNow({
        prioritas: 1,
        sentToday: nearCap,
        dailyCap: cap,
        nowEpoch: noonWita,
      }),
    ).toEqual({ send: true });

    // Semua email berhenti pada 90/90
    expect(
      canSendEmailNow({
        prioritas: 1,
        sentToday: cap,
        dailyCap: cap,
        nowEpoch: noonWita,
      }),
    ).toEqual({ send: false, reason: 'daily_cap_reached' });
  });

  it('menahan pengingat/pesan massal pada jam tenang WITA (21.00–07.00), tidak menahan prioritas 1-2', () => {
    const nightWita = Math.floor(Date.parse('2026-12-20T22:30:00+08:00') / 1000);
    const morningWita = Math.floor(Date.parse('2026-12-20T08:00:00+08:00') / 1000);

    expect(isQuietHoursWita(nightWita)).toBe(true);
    expect(isQuietHoursWita(morningWita)).toBe(false);

    expect(
      canSendEmailNow({
        prioritas: 5,
        sentToday: 0,
        dailyCap: 400,
        nowEpoch: nightWita,
      }),
    ).toEqual({ send: false, reason: 'quiet_hours' });

    expect(
      canSendEmailNow({
        prioritas: 1,
        sentToday: 0,
        dailyCap: 400,
        nowEpoch: nightWita,
      }),
    ).toEqual({ send: true });
  });

  it('computeRetryDelaySeconds memberi jeda bertahap 5 menit lalu 30 menit', () => {
    expect(computeRetryDelaySeconds(1)).toBe(300);
    expect(computeRetryDelaySeconds(2)).toBe(1800);
  });

  it('buildNotificationEmail memberi awalan [Kompres], menyertakan footer keamanan, dan meng-escape HTML', () => {
    expect(formatEmailSubject('Laporan disetujui')).toBe('[Kompres] Laporan disetujui');
    expect(formatEmailSubject('[Kompres] Sudah berawalan')).toBe('[Kompres] Sudah berawalan');

    const mail = buildNotificationEmail({
      recipientName: 'Rifky',
      title: 'Hasil verifikasi',
      body: 'Selamat <script>alert(1)</script> tahap finalis disetujui.',
      tautan: 'https://kompres.perisai.id/lomba-saya/1',
    });

    expect(mail.subject).toBe('[Kompres] Hasil verifikasi');
    expect(mail.text).toContain('Halo Rifky,');
    expect(mail.text).toContain(EMAIL_SECURITY_FOOTER);
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
  });

  it('parseExternalEmailList memisahkan alamat valid, duplikat, dan tidak valid', () => {
    const res = parseExternalEmailList('Mentor@UMI.ac.id, mentor@umi.ac.id\nbukan-email; rekan@test.org');
    expect(res.valid).toEqual(['mentor@umi.ac.id', 'rekan@test.org']);
    expect(res.invalid).toEqual(['bukan-email']);
  });

  it('composeNotificationSchema menolak tautan javascript: dan target manual kosong', () => {
    const xssLink = composeNotificationSchema.safeParse({
      target_type: 'semua_pengurus',
      judul: 'Pengumuman',
      isi: 'Isi pesan pengumuman minimal sepuluh karakter.',
      tautan: 'javascript:alert(1)',
    });
    expect(xssLink.success).toBe(false);

    const emptyManual = composeNotificationSchema.safeParse({
      target_type: 'manual',
      selected_prns: [],
      external_emails_raw: '',
      judul: 'Pengumuman',
      isi: 'Isi pesan pengumuman minimal sepuluh karakter.',
    });
    expect(emptyManual.success).toBe(false);
  });
});

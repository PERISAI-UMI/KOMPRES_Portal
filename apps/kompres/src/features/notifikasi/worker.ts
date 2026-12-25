import { getDb } from '@perisai/db';
import { buildNotificationEmail, getMailSender, type MailSender } from '@/lib/mail';
import {
  MAX_MAIL_ATTEMPTS,
  canSendEmailNow,
  computeRetryDelaySeconds,
  getMailDailyCap,
  getStartOfTodayWitaEpoch,
  isValidEmailAddress,
} from './rules';

export const EMAIL_PROBLEM_KIND = 'email_bermasalah' as const;
const EMAIL_CLAIM_PREFIX = '__kompres_email_claim__:';
const EMAIL_CLAIM_TTL_SECONDS = 10 * 60;

export interface ProcessQueueSummary {
  processed: number;
  sent: number;
  retried: number;
  failed: number;
  skipped: number;
  sentToday: number;
  dailyCap: number;
}

/**
 * Memproses satu batch kecil antrean email (outbox) secara terkendali:
 * - Memprioritaskan notifikasi penting (prioritas 1–2)
 * - Menghormati MAIL_DAILY_CAP (400) dan quiet hours WITA (21.00–07.00)
 * - Melewati alamat email yang ditandai bermasalah
 * - Retry maks 3 kali dengan jeda bertahap
 */
export async function processEmailQueue(params?: {
  limit?: number;
  mailSender?: MailSender;
  nowEpoch?: number;
}): Promise<ProcessQueueSummary> {
  const db = getDb();
  const limit = Math.min(Math.max(1, params?.limit ?? 10), 25);
  const mailSender = params?.mailSender ?? getMailSender();
  const nowEpoch = params?.nowEpoch ?? Math.floor(Date.now() / 1000);
  const dailyCap = getMailDailyCap();
  const startOfToday = getStartOfTodayWitaEpoch(nowEpoch);

  const [sentTodayInitial, problemRows, queuedRows] = await Promise.all([
    db.t_Notifikasi.count({
      where: {
        kanal: 'email',
        status: 'terkirim',
        dikirim_pada: { gte: startOfToday },
      },
    }),
    db.t_Notifikasi.findMany({
      where: { jenis: EMAIL_PROBLEM_KIND, status: 'dibatalkan' },
      select: { email_tujuan: true },
    }),
    db.t_Notifikasi.findMany({
      where: {
        kanal: 'email',
        status: 'antre',
        jadwal_kirim: { lte: nowEpoch },
      },
      orderBy: [{ prioritas: 'asc' }, { jadwal_kirim: 'asc' }, { id_notifikasi: 'asc' }],
      take: limit,
      include: {
        M_Anggota_T_Notifikasi_id_perisaiToM_Anggota: {
          select: { nama_lengkap: true },
        },
      },
    }),
  ]);

  const problemEmailSet = new Set(
    problemRows
      .map((r) => r.email_tujuan?.trim().toLowerCase())
      .filter((v): v is string => Boolean(v)),
  );

  let sentToday = sentTodayInitial;
  let processed = 0;
  let sent = 0;
  let retried = 0;
  let failed = 0;
  let skipped = 0;

  for (const row of queuedRows) {
    const claimToken = `${EMAIL_CLAIM_PREFIX}${crypto.randomUUID()}`;
    const claimed = await db.t_Notifikasi.updateMany({
      where: {
        id_notifikasi: row.id_notifikasi,
        kanal: 'email',
        status: 'antre',
        jadwal_kirim: { lte: nowEpoch },
      },
      data: {
        pesan_error: claimToken,
        jadwal_kirim: nowEpoch + EMAIL_CLAIM_TTL_SECONDS,
      },
    });
    if (claimed.count !== 1) continue;

    const email = row.email_tujuan?.trim().toLowerCase() ?? '';
    if (!email || !isValidEmailAddress(email) || problemEmailSet.has(email)) {
      processed++;
      failed++;
      await db.t_Notifikasi.updateMany({
        where: { id_notifikasi: row.id_notifikasi, pesan_error: claimToken },
        data: {
          status: 'gagal',
          percobaan: row.percobaan + 1,
          pesan_error: problemEmailSet.has(email)
            ? 'Alamat email ditandai bermasalah oleh Kompres.'
            : 'Alamat email penerima tidak valid.',
        },
      });
      continue;
    }

    const decision = canSendEmailNow({
      prioritas: row.prioritas,
      sentToday,
      dailyCap,
      nowEpoch,
    });

    if (!decision.send) {
      skipped++;
      await db.t_Notifikasi.updateMany({
        where: { id_notifikasi: row.id_notifikasi, pesan_error: claimToken },
        data: { pesan_error: null, jadwal_kirim: nowEpoch + 300 },
      });
      continue;
    }

    processed++;
    const recipientName =
      row.M_Anggota_T_Notifikasi_id_perisaiToM_Anggota?.nama_lengkap ?? 'Pengurus';
    const message = buildNotificationEmail({
      recipientName,
      title: row.judul,
      body: row.isi,
      tautan: row.tautan,
    });

    const result = await mailSender.send({
      to: email,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });

    if (result.ok) {
      sent++;
      sentToday++;
      await db.t_Notifikasi.updateMany({
        where: { id_notifikasi: row.id_notifikasi, pesan_error: claimToken },
        data: {
          status: 'terkirim',
          dikirim_pada: nowEpoch,
          percobaan: row.percobaan + 1,
          pesan_error: null,
        },
      });
    } else {
      const nextAttempt = row.percobaan + 1;
      if (nextAttempt >= MAX_MAIL_ATTEMPTS) {
        failed++;
        await db.t_Notifikasi.updateMany({
          where: { id_notifikasi: row.id_notifikasi, pesan_error: claimToken },
          data: {
            status: 'gagal',
            percobaan: nextAttempt,
            pesan_error: result.error,
          },
        });
      } else {
        retried++;
        const delay = computeRetryDelaySeconds(nextAttempt);
        await db.t_Notifikasi.updateMany({
          where: { id_notifikasi: row.id_notifikasi, pesan_error: claimToken },
          data: {
            status: 'antre',
            percobaan: nextAttempt,
            jadwal_kirim: nowEpoch + delay,
            pesan_error: result.error,
          },
        });
      }
    }
  }

  return {
    processed,
    sent,
    retried,
    failed,
    skipped,
    sentToday,
    dailyCap,
  };
}

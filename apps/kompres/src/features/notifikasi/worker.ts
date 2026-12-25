import {
  and,
  asc,
  count,
  eq,
  getDb,
  gte,
  lte,
  M_Anggota,
  T_Notifikasi,
} from '@perisai/db';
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

  const [sentTodayRows, problemRows, queuedRows] = await Promise.all([
    db
      .select({ total: count() })
      .from(T_Notifikasi)
      .where(
        and(
          eq(T_Notifikasi.kanal, 'email'),
          eq(T_Notifikasi.status, 'terkirim'),
          gte(T_Notifikasi.dikirim_pada, startOfToday),
        ),
      ),
    db
      .select({ email_tujuan: T_Notifikasi.email_tujuan })
      .from(T_Notifikasi)
      .where(and(eq(T_Notifikasi.jenis, EMAIL_PROBLEM_KIND), eq(T_Notifikasi.status, 'dibatalkan'))),
    db
      .select({
        id_notifikasi: T_Notifikasi.id_notifikasi,
        email_tujuan: T_Notifikasi.email_tujuan,
        prioritas: T_Notifikasi.prioritas,
        percobaan: T_Notifikasi.percobaan,
        judul: T_Notifikasi.judul,
        isi: T_Notifikasi.isi,
        tautan: T_Notifikasi.tautan,
        nama_lengkap: M_Anggota.nama_lengkap,
      })
      .from(T_Notifikasi)
      .leftJoin(M_Anggota, eq(M_Anggota.id_perisai, T_Notifikasi.id_perisai))
      .where(
        and(
          eq(T_Notifikasi.kanal, 'email'),
          eq(T_Notifikasi.status, 'antre'),
          lte(T_Notifikasi.jadwal_kirim, nowEpoch),
        ),
      )
      .orderBy(
        asc(T_Notifikasi.prioritas),
        asc(T_Notifikasi.jadwal_kirim),
        asc(T_Notifikasi.id_notifikasi),
      )
      .limit(limit),
  ]);

  const sentTodayInitial = sentTodayRows[0]?.total ?? 0;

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
    const claimed = await db
      .update(T_Notifikasi)
      .set({
        pesan_error: claimToken,
        jadwal_kirim: nowEpoch + EMAIL_CLAIM_TTL_SECONDS,
      })
      .where(
        and(
          eq(T_Notifikasi.id_notifikasi, row.id_notifikasi),
          eq(T_Notifikasi.kanal, 'email'),
          eq(T_Notifikasi.status, 'antre'),
          lte(T_Notifikasi.jadwal_kirim, nowEpoch),
        ),
      )
      .returning({ id_notifikasi: T_Notifikasi.id_notifikasi });
    if (claimed.length !== 1) continue;

    const email = row.email_tujuan?.trim().toLowerCase() ?? '';
    if (!email || !isValidEmailAddress(email) || problemEmailSet.has(email)) {
      processed++;
      failed++;
      await db
        .update(T_Notifikasi)
        .set({
          status: 'gagal',
          percobaan: row.percobaan + 1,
          pesan_error: problemEmailSet.has(email)
            ? 'Alamat email ditandai bermasalah oleh Kompres.'
            : 'Alamat email penerima tidak valid.',
        })
        .where(
          and(
            eq(T_Notifikasi.id_notifikasi, row.id_notifikasi),
            eq(T_Notifikasi.pesan_error, claimToken),
          ),
        );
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
      await db
        .update(T_Notifikasi)
        .set({ pesan_error: null, jadwal_kirim: nowEpoch + 300 })
        .where(
          and(
            eq(T_Notifikasi.id_notifikasi, row.id_notifikasi),
            eq(T_Notifikasi.pesan_error, claimToken),
          ),
        );
      continue;
    }

    processed++;
    const recipientName = row.nama_lengkap ?? 'Pengurus';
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
      await db
        .update(T_Notifikasi)
        .set({
          status: 'terkirim',
          dikirim_pada: nowEpoch,
          percobaan: row.percobaan + 1,
          pesan_error: null,
        })
        .where(
          and(
            eq(T_Notifikasi.id_notifikasi, row.id_notifikasi),
            eq(T_Notifikasi.pesan_error, claimToken),
          ),
        );
    } else {
      const nextAttempt = row.percobaan + 1;
      if (nextAttempt >= MAX_MAIL_ATTEMPTS) {
        failed++;
        await db
          .update(T_Notifikasi)
          .set({
            status: 'gagal',
            percobaan: nextAttempt,
            pesan_error: result.error,
          })
          .where(
            and(
              eq(T_Notifikasi.id_notifikasi, row.id_notifikasi),
              eq(T_Notifikasi.pesan_error, claimToken),
            ),
          );
      } else {
        retried++;
        const delay = computeRetryDelaySeconds(nextAttempt);
        await db
          .update(T_Notifikasi)
          .set({
            status: 'antre',
            percobaan: nextAttempt,
            jadwal_kirim: nowEpoch + delay,
            pesan_error: result.error,
          })
          .where(
            and(
              eq(T_Notifikasi.id_notifikasi, row.id_notifikasi),
              eq(T_Notifikasi.pesan_error, claimToken),
            ),
          );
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

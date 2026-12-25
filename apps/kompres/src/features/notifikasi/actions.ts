'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getDb, type Prisma } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession, hasKompresDocumentAuthority } from '@/lib/auth/session';
import { isValidEmailAddress, parseExternalEmailList } from './rules';
import {
  composeNotificationSchema,
  markEmailProblemSchema,
  type ComposeNotificationInput,
  type MarkEmailProblemInput,
} from './schema';
import { EMAIL_PROBLEM_KIND, processEmailQueue, type ProcessQueueSummary } from './worker';
import { insertNotificationsIgnoreDuplicates } from './outbox';

export type NotificationActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: string };

/** Tandai satu notifikasi kotak masuk portal milik sendiri sebagai dibaca. */
export async function markNotificationRead(
  idNotifikasi: number,
): Promise<NotificationActionResult<{ id_notifikasi: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (!hasPermission(session.permissions, 'kompres:self:read')) {
    return { ok: false, error: 'Akun ini tidak memiliki izin membaca notifikasi.' };
  }
  if (!Number.isInteger(idNotifikasi) || idNotifikasi <= 0) {
    return { ok: false, error: 'ID notifikasi tidak valid.' };
  }

  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  await db.t_Notifikasi.updateMany({
    where: {
      id_notifikasi: idNotifikasi,
      id_perisai: session.idPerisai,
      kanal: 'portal',
      dibaca_pada: null,
    },
    data: { dibaca_pada: nowEpoch },
  });

  revalidatePath('/notifikasi');
  revalidatePath('/');
  return { ok: true, data: { id_notifikasi: idNotifikasi } };
}

/** Tandai semua notifikasi kotak masuk portal milik sendiri sebagai dibaca. */
export async function markAllNotificationsRead(): Promise<
  NotificationActionResult<{ updated: number }>
> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (!hasPermission(session.permissions, 'kompres:self:read')) {
    return { ok: false, error: 'Akun ini tidak memiliki izin membaca notifikasi.' };
  }

  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  const res = await db.t_Notifikasi.updateMany({
    where: {
      id_perisai: session.idPerisai,
      kanal: 'portal',
      status: 'terkirim',
      dibaca_pada: null,
    },
    data: { dibaca_pada: nowEpoch },
  });

  revalidatePath('/notifikasi');
  revalidatePath('/');
  return { ok: true, data: { updated: res.count } };
}

/**
 * Kirim pesan bebas dari Kompres ke penerima pilihan (kotak masuk portal + antrean email).
 * Urutan pemeriksaan: sesi → app_scope → KOMPRES_ADMIN + kompres:notify → Zod.
 */
export async function composeNotification(
  rawInput: ComposeNotificationInput,
): Promise<NotificationActionResult<{ portalCount: number; emailQueuedCount: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:notify')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mengirim notifikasi.',
    };
  }

  const parsed = composeNotificationSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian pesan belum valid.';
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  const jadwalKirim = data.jadwal_kirim_wita
    ? Math.floor(Date.parse(`${data.jadwal_kirim_wita}:00+08:00`) / 1000)
    : nowEpoch;

  if (Number.isNaN(jadwalKirim)) {
    return { ok: false, error: 'Jadwal kirim tidak valid.' };
  }

  // Kumpulkan daftar anggota internal sesuai target_type
  let targetPrns: string[] = [];
  if (data.target_type === 'semua_pengurus') {
    const all = await db.m_Anggota.findMany({
      where: { status: 'aktif', deleted_at: null },
      select: { id_perisai: true },
    });
    targetPrns = all.map((a) => a.id_perisai);
  } else if (data.target_type === 'departemen' && data.id_departemen) {
    const periode = await db.m_Periode.findFirst({
      where: { is_active: 1 },
      select: { id_periode: true },
    });
    if (periode) {
      const kep = await db.t_Kepengurusan.findMany({
        where: {
          id_periode: periode.id_periode,
          id_departemen: data.id_departemen,
          status: 'aktif',
        },
        select: { id_perisai: true },
      });
      targetPrns = kep.map((k) => k.id_perisai);
    }
  } else if (data.target_type === 'peserta_lomba' && data.id_partisipasi) {
    const anggotaTim = await db.t_Partisipasi_Anggota.findMany({
      where: { id_partisipasi: data.id_partisipasi, id_perisai: { not: null } },
      select: { id_perisai: true },
    });
    targetPrns = anggotaTim.map((a) => a.id_perisai).filter((v): v is string => v !== null);
  } else if (data.target_type === 'manual') {
    targetPrns = Array.from(new Set(data.selected_prns));
  }

  const internalMembers =
    targetPrns.length > 0
      ? await db.m_Anggota.findMany({
          where: {
            id_perisai: { in: Array.from(new Set(targetPrns)) },
            status: 'aktif',
            deleted_at: null,
          },
          select: { id_perisai: true, email: true },
        })
      : [];

  const externalList = parseExternalEmailList(data.external_emails_raw).valid;
  if (internalMembers.length === 0 && externalList.length === 0) {
    return {
      ok: false,
      error: 'Tidak ada penerima yang cocok. Pilih target lain atau tambahkan alamat email luar.',
    };
  }

  const problemRows = await db.t_Notifikasi.findMany({
    where: { jenis: EMAIL_PROBLEM_KIND, status: 'dibatalkan' },
    select: { email_tujuan: true },
  });
  const problemSet = new Set(
    problemRows
      .map((r) => r.email_tujuan?.trim().toLowerCase())
      .filter((v): v is string => Boolean(v)),
  );

  const batchKey = `pesan:${crypto.randomUUID().slice(0, 12)}`;
  let portalCount = 0;
  let emailQueuedCount = 0;

  await db.$transaction(async (tx) => {
    const notificationRows: Prisma.T_NotifikasiCreateManyInput[] = [];
    for (const member of internalMembers) {
      notificationRows.push({
        id_perisai: member.id_perisai,
        email_tujuan: null,
        kanal: 'portal',
        jenis: 'pesan_bebas',
        judul: data.judul,
        isi: data.isi,
        tautan: data.tautan,
        prioritas: 5,
        status: 'terkirim',
        jadwal_kirim: nowEpoch,
        dikirim_pada: nowEpoch,
        dedup_key: batchKey,
        dibuat_oleh: session.idPerisai,
        created_at: nowEpoch,
      });
      portalCount++;

      const emailLower = (member.email ?? '').trim().toLowerCase();
      if (isValidEmailAddress(emailLower) && !problemSet.has(emailLower)) {
        notificationRows.push({
          id_perisai: member.id_perisai,
          email_tujuan: emailLower,
          kanal: 'email',
          jenis: 'pesan_bebas',
          judul: data.judul,
          isi: data.isi,
          tautan: data.tautan,
          prioritas: 5,
          status: 'antre',
          jadwal_kirim: jadwalKirim,
          dedup_key: batchKey,
          dibuat_oleh: session.idPerisai,
          created_at: nowEpoch,
        });
        emailQueuedCount++;
      }
    }

    for (const extEmail of externalList) {
      if (problemSet.has(extEmail)) continue;
      notificationRows.push({
        id_perisai: null,
        email_tujuan: extEmail,
        kanal: 'email',
        jenis: 'pesan_bebas',
        judul: data.judul,
        isi: data.isi,
        tautan: data.tautan,
        prioritas: 5,
        status: 'antre',
        jadwal_kirim: jadwalKirim,
        dedup_key: `${batchKey}:ext:${extEmail}`,
        dibuat_oleh: session.idPerisai,
        created_at: nowEpoch,
      });
      emailQueuedCount++;
    }

    await insertNotificationsIgnoreDuplicates(tx, notificationRows);

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'SEND_NOTIFICATION',
      entitas: 'kompetisi',
      idEntitas: batchKey,
      dataLama: null,
      dataBaru: {
        target_type: data.target_type,
        judul: data.judul,
        portal_count: portalCount,
        email_queued_count: emailQueuedCount,
      },
    });
  });

  revalidatePath('/kompres/notifikasi');
  revalidatePath('/notifikasi');
  return { ok: true, data: { portalCount, emailQueuedCount } };
}

/**
 * Menandai atau mencabut penanda alamat email bermasalah (pantulan/bounce).
 * Disimpan sebagai catatan di T_Notifikasi tanpa mengubah M_Anggota.email.
 */
export async function markEmailProblem(
  rawInput: MarkEmailProblemInput,
): Promise<NotificationActionResult<{ email: string; resolved: boolean }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:notify')
  ) {
    return {
      ok: false,
      error:
        'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat menandai email bermasalah.',
    };
  }

  const parsed = markEmailProblemSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian penanda email bermasalah belum valid.';
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const db = getDb();
  const dedupKey = `email_problem:${data.email}`;
  const nowEpoch = Math.floor(Date.now() / 1000);

  if (data.resolved) {
    await db.t_Notifikasi.deleteMany({
      where: { jenis: EMAIL_PROBLEM_KIND, dedup_key: dedupKey },
    });
  } else {
    const existing = await db.t_Notifikasi.findFirst({
      where: { jenis: EMAIL_PROBLEM_KIND, dedup_key: dedupKey },
      select: { id_notifikasi: true },
    });

    // Cari id_perisai pemilik email jika belum dikirim eksplisit
    let idPerisai = data.id_perisai;
    if (!idPerisai) {
      const rows = await db.$queryRaw<Array<{ id_perisai: string }>>`
        SELECT id_perisai FROM M_Anggota WHERE LOWER(email) = ${data.email} LIMIT 1
      `;
      idPerisai = rows[0]?.id_perisai ?? null;
    }

    if (existing) {
      await db.t_Notifikasi.update({
        where: { id_notifikasi: existing.id_notifikasi },
        data: {
          id_perisai: idPerisai,
          pesan_error: data.alasan,
          isi: data.alasan,
          dibuat_oleh: session.idPerisai,
        },
      });
    } else {
      await db.t_Notifikasi.create({
        data: {
          id_perisai: idPerisai,
          email_tujuan: data.email,
          kanal: 'portal',
          jenis: EMAIL_PROBLEM_KIND,
          judul: `Email bermasalah: ${data.email}`,
          isi: data.alasan,
          prioritas: 9,
          status: 'dibatalkan',
          pesan_error: data.alasan,
          dedup_key: dedupKey,
          dibuat_oleh: session.idPerisai,
          created_at: nowEpoch,
        },
      });
    }
  }

  revalidatePath('/kompres/notifikasi');
  revalidatePath('/kompres/notifikasi/baru');
  return { ok: true, data: { email: data.email, resolved: data.resolved } };
}

export async function requeueFailedNotification(
  idNotifikasi: number,
): Promise<NotificationActionResult<{ id_notifikasi: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:notify')
  ) {
    return { ok: false, error: 'Anda tidak memiliki izin mengelola antrean notifikasi.' };
  }

  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  await db.t_Notifikasi.updateMany({
    where: { id_notifikasi: idNotifikasi, kanal: 'email', status: 'gagal' },
    data: { status: 'antre', percobaan: 0, jadwal_kirim: nowEpoch, pesan_error: null },
  });

  revalidatePath('/kompres/notifikasi');
  return { ok: true, data: { id_notifikasi: idNotifikasi } };
}

export async function runEmailQueueNow(): Promise<NotificationActionResult<ProcessQueueSummary>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:notify')
  ) {
    return { ok: false, error: 'Anda tidak memiliki izin memproses antrean email.' };
  }

  const summary = await processEmailQueue({ limit: 10 });
  revalidatePath('/kompres/notifikasi');
  return { ok: true, data: summary };
}

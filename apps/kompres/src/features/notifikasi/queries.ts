import { getDb } from '@perisai/db';
import { isSmtpConfigured } from '@/lib/mail';
import { getMailDailyCap, getStartOfTodayWitaEpoch, isValidEmailAddress } from './rules';
import { EMAIL_PROBLEM_KIND } from './worker';

export interface PortalNotificationItem {
  id_notifikasi: number;
  jenis: string;
  judul: string;
  isi: string;
  tautan: string | null;
  dibaca_pada: number | null;
  created_at: number;
}

export async function listUserPortalNotifications(idPerisai: string) {
  const db = getDb();
  const [items, unreadCount] = await Promise.all([
    db.t_Notifikasi.findMany({
      where: {
        id_perisai: idPerisai,
        kanal: 'portal',
        status: 'terkirim',
      },
      orderBy: { created_at: 'desc' },
      take: 60,
      select: {
        id_notifikasi: true,
        jenis: true,
        judul: true,
        isi: true,
        tautan: true,
        dibaca_pada: true,
        created_at: true,
      },
    }),
    db.t_Notifikasi.count({
      where: {
        id_perisai: idPerisai,
        kanal: 'portal',
        status: 'terkirim',
        dibaca_pada: null,
      },
    }),
  ]);

  return { items, unreadCount };
}

export async function getNotificationAdminDashboard() {
  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  const startOfToday = getStartOfTodayWitaEpoch(nowEpoch);
  const dailyCap = getMailDailyCap();

  const [sentToday, queuedCount, failedCount, recentOutbox, failedRows, problemRows] =
    await Promise.all([
      db.t_Notifikasi.count({
        where: {
          kanal: 'email',
          status: 'terkirim',
          dikirim_pada: { gte: startOfToday },
        },
      }),
      db.t_Notifikasi.count({
        where: { kanal: 'email', status: 'antre' },
      }),
      db.t_Notifikasi.count({
        where: { kanal: 'email', status: 'gagal' },
      }),
      db.t_Notifikasi.findMany({
        where: {
          kanal: 'email',
          jenis: { not: EMAIL_PROBLEM_KIND },
        },
        orderBy: [{ created_at: 'desc' }, { id_notifikasi: 'desc' }],
        take: 40,
        include: {
          M_Anggota_T_Notifikasi_id_perisaiToM_Anggota: {
            select: { nama_lengkap: true },
          },
        },
      }),
      db.t_Notifikasi.findMany({
        where: { kanal: 'email', status: 'gagal' },
        orderBy: { created_at: 'desc' },
        take: 30,
        include: {
          M_Anggota_T_Notifikasi_id_perisaiToM_Anggota: {
            select: { nama_lengkap: true },
          },
        },
      }),
      db.t_Notifikasi.findMany({
        where: { jenis: EMAIL_PROBLEM_KIND, status: 'dibatalkan' },
        orderBy: { created_at: 'desc' },
        include: {
          M_Anggota_T_Notifikasi_id_perisaiToM_Anggota: {
            select: { nama_lengkap: true },
          },
        },
      }),
    ]);

  return {
    smtpConfigured: isSmtpConfigured(),
    sentToday,
    dailyCap,
    queuedCount,
    failedCount,
    recentOutbox: recentOutbox.map((r) => ({
      id_notifikasi: r.id_notifikasi,
      id_perisai: r.id_perisai,
      namaPenerima: r.M_Anggota_T_Notifikasi_id_perisaiToM_Anggota?.nama_lengkap ?? null,
      email_tujuan: r.email_tujuan,
      judul: r.judul,
      prioritas: r.prioritas,
      status: r.status,
      percobaan: r.percobaan,
      pesan_error: r.pesan_error,
      jadwal_kirim: r.jadwal_kirim,
      dikirim_pada: r.dikirim_pada,
      created_at: r.created_at,
    })),
    failedRows: failedRows.map((r) => ({
      id_notifikasi: r.id_notifikasi,
      id_perisai: r.id_perisai,
      namaPenerima: r.M_Anggota_T_Notifikasi_id_perisaiToM_Anggota?.nama_lengkap ?? null,
      email_tujuan: r.email_tujuan,
      judul: r.judul,
      percobaan: r.percobaan,
      pesan_error: r.pesan_error,
      created_at: r.created_at,
    })),
    problemEmails: problemRows.map((r) => ({
      id_notifikasi: r.id_notifikasi,
      email: r.email_tujuan ?? '',
      id_perisai: r.id_perisai,
      namaAnggota: r.M_Anggota_T_Notifikasi_id_perisaiToM_Anggota?.nama_lengkap ?? null,
      alasan: r.pesan_error ?? r.isi,
      created_at: r.created_at,
    })),
  };
}

export interface ComposeMemberOption {
  id_perisai: string;
  nama_lengkap: string;
  email: string;
  id_departemen: number | null;
  departemenNama: string;
  emailValid: boolean;
  emailProblematic: boolean;
}

export interface ComposeParticipationOption {
  id_partisipasi: number;
  judul_kompetisi: string;
  tingkat: string;
  memberPrns: string[];
}

export async function getComposeRecipientOptions() {
  const db = getDb();
  const periode = await db.m_Periode.findFirst({
    where: { is_active: 1 },
    select: { id_periode: true },
  });

  const [departments, members, kepengurusan, participations, problemRows] = await Promise.all([
    db.m_Departemen.findMany({
      where: { is_active: 1 },
      orderBy: { urutan: 'asc' },
      select: { id_departemen: true, nama_departemen: true },
    }),
    db.m_Anggota.findMany({
      where: { status: 'aktif', deleted_at: null },
      orderBy: { nama_lengkap: 'asc' },
      select: { id_perisai: true, nama_lengkap: true, email: true },
    }),
    periode
      ? db.t_Kepengurusan.findMany({
          where: { id_periode: periode.id_periode, status: 'aktif' },
          include: { M_Departemen: { select: { nama_departemen: true } } },
        })
      : Promise.resolve([]),
    db.t_Partisipasi_Lomba.findMany({
      orderBy: { updated_at: 'desc' },
      take: 60,
      include: {
        T_Partisipasi_Anggota: { select: { id_perisai: true } },
      },
    }),
    db.t_Notifikasi.findMany({
      where: { jenis: EMAIL_PROBLEM_KIND, status: 'dibatalkan' },
      take: 500,
      orderBy: { created_at: 'desc' },
      select: { email_tujuan: true },
    }),
  ]);

  const deptByPrn = new Map<string, { id: number | null; nama: string }>();
  for (const k of kepengurusan) {
    deptByPrn.set(k.id_perisai, {
      id: k.id_departemen,
      nama: k.M_Departemen?.nama_departemen ?? 'Pengurus Inti',
    });
  }

  const problemSet = new Set(
    problemRows
      .map((p) => p.email_tujuan?.trim().toLowerCase())
      .filter((v): v is string => Boolean(v)),
  );

  const memberOptions: ComposeMemberOption[] = members.map((m) => {
    const emailLower = (m.email ?? '').trim().toLowerCase();
    const dept = deptByPrn.get(m.id_perisai);
    return {
      id_perisai: m.id_perisai,
      nama_lengkap: m.nama_lengkap,
      email: m.email,
      id_departemen: dept?.id ?? null,
      departemenNama: dept?.nama ?? 'Pengurus Inti',
      emailValid: isValidEmailAddress(emailLower),
      emailProblematic: problemSet.has(emailLower),
    };
  });

  const participationOptions: ComposeParticipationOption[] = participations.map((p) => ({
    id_partisipasi: p.id_partisipasi,
    judul_kompetisi: p.judul_kompetisi,
    tingkat: p.tingkat,
    memberPrns: p.T_Partisipasi_Anggota.map((a) => a.id_perisai).filter(
      (v): v is string => v !== null,
    ),
  }));

  return {
    departments,
    members: memberOptions,
    participations: participationOptions,
    problemEmails: Array.from(problemSet),
  };
}

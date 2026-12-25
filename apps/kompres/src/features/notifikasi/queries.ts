import {
  and,
  asc,
  count,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  isNull,
  M_Anggota,
  M_Departemen,
  M_Periode,
  ne,
  T_Kepengurusan,
  T_Notifikasi,
  T_Partisipasi_Anggota,
  T_Partisipasi_Lomba,
} from '@perisai/db';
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
  const [items, unreadRows] = await Promise.all([
    db
      .select({
        id_notifikasi: T_Notifikasi.id_notifikasi,
        jenis: T_Notifikasi.jenis,
        judul: T_Notifikasi.judul,
        isi: T_Notifikasi.isi,
        tautan: T_Notifikasi.tautan,
        dibaca_pada: T_Notifikasi.dibaca_pada,
        created_at: T_Notifikasi.created_at,
      })
      .from(T_Notifikasi)
      .where(
        and(
          eq(T_Notifikasi.id_perisai, idPerisai),
          eq(T_Notifikasi.kanal, 'portal'),
          eq(T_Notifikasi.status, 'terkirim'),
        ),
      )
      .orderBy(desc(T_Notifikasi.created_at))
      .limit(60),
    db
      .select({ total: count() })
      .from(T_Notifikasi)
      .where(
        and(
          eq(T_Notifikasi.id_perisai, idPerisai),
          eq(T_Notifikasi.kanal, 'portal'),
          eq(T_Notifikasi.status, 'terkirim'),
          isNull(T_Notifikasi.dibaca_pada),
        ),
      ),
  ]);

  return { items, unreadCount: unreadRows[0]?.total ?? 0 };
}

export async function getNotificationAdminDashboard() {
  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  const startOfToday = getStartOfTodayWitaEpoch(nowEpoch);
  const dailyCap = getMailDailyCap();

  const [sentTodayRows, queuedRows, failedCountRows, recentOutbox, failedRows, problemRows] =
    await Promise.all([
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
        .select({ total: count() })
        .from(T_Notifikasi)
        .where(and(eq(T_Notifikasi.kanal, 'email'), eq(T_Notifikasi.status, 'antre'))),
      db
        .select({ total: count() })
        .from(T_Notifikasi)
        .where(and(eq(T_Notifikasi.kanal, 'email'), eq(T_Notifikasi.status, 'gagal'))),
      db
        .select({
          id_notifikasi: T_Notifikasi.id_notifikasi,
          id_perisai: T_Notifikasi.id_perisai,
          nama_lengkap: M_Anggota.nama_lengkap,
          email_tujuan: T_Notifikasi.email_tujuan,
          judul: T_Notifikasi.judul,
          prioritas: T_Notifikasi.prioritas,
          status: T_Notifikasi.status,
          percobaan: T_Notifikasi.percobaan,
          pesan_error: T_Notifikasi.pesan_error,
          jadwal_kirim: T_Notifikasi.jadwal_kirim,
          dikirim_pada: T_Notifikasi.dikirim_pada,
          created_at: T_Notifikasi.created_at,
        })
        .from(T_Notifikasi)
        .leftJoin(M_Anggota, eq(M_Anggota.id_perisai, T_Notifikasi.id_perisai))
        .where(and(eq(T_Notifikasi.kanal, 'email'), ne(T_Notifikasi.jenis, EMAIL_PROBLEM_KIND)))
        .orderBy(desc(T_Notifikasi.created_at), desc(T_Notifikasi.id_notifikasi))
        .limit(40),
      db
        .select({
          id_notifikasi: T_Notifikasi.id_notifikasi,
          id_perisai: T_Notifikasi.id_perisai,
          nama_lengkap: M_Anggota.nama_lengkap,
          email_tujuan: T_Notifikasi.email_tujuan,
          judul: T_Notifikasi.judul,
          percobaan: T_Notifikasi.percobaan,
          pesan_error: T_Notifikasi.pesan_error,
          created_at: T_Notifikasi.created_at,
        })
        .from(T_Notifikasi)
        .leftJoin(M_Anggota, eq(M_Anggota.id_perisai, T_Notifikasi.id_perisai))
        .where(and(eq(T_Notifikasi.kanal, 'email'), eq(T_Notifikasi.status, 'gagal')))
        .orderBy(desc(T_Notifikasi.created_at))
        .limit(30),
      db
        .select({
          id_notifikasi: T_Notifikasi.id_notifikasi,
          email_tujuan: T_Notifikasi.email_tujuan,
          id_perisai: T_Notifikasi.id_perisai,
          nama_lengkap: M_Anggota.nama_lengkap,
          pesan_error: T_Notifikasi.pesan_error,
          isi: T_Notifikasi.isi,
          created_at: T_Notifikasi.created_at,
        })
        .from(T_Notifikasi)
        .leftJoin(M_Anggota, eq(M_Anggota.id_perisai, T_Notifikasi.id_perisai))
        .where(
          and(eq(T_Notifikasi.jenis, EMAIL_PROBLEM_KIND), eq(T_Notifikasi.status, 'dibatalkan')),
        )
        .orderBy(desc(T_Notifikasi.created_at)),
    ]);

  return {
    smtpConfigured: isSmtpConfigured(),
    sentToday: sentTodayRows[0]?.total ?? 0,
    dailyCap,
    queuedCount: queuedRows[0]?.total ?? 0,
    failedCount: failedCountRows[0]?.total ?? 0,
    recentOutbox: recentOutbox.map((r) => ({
      id_notifikasi: r.id_notifikasi,
      id_perisai: r.id_perisai,
      namaPenerima: r.nama_lengkap ?? null,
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
      namaPenerima: r.nama_lengkap ?? null,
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
      namaAnggota: r.nama_lengkap ?? null,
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
  const [periode] = await db
    .select({ id_periode: M_Periode.id_periode })
    .from(M_Periode)
    .where(eq(M_Periode.is_active, 1))
    .limit(1);

  const [departments, members, kepengurusan, participations, problemRows] = await Promise.all([
    db
      .select({
        id_departemen: M_Departemen.id_departemen,
        nama_departemen: M_Departemen.nama_departemen,
      })
      .from(M_Departemen)
      .where(eq(M_Departemen.is_active, 1))
      .orderBy(asc(M_Departemen.urutan)),
    db
      .select({
        id_perisai: M_Anggota.id_perisai,
        nama_lengkap: M_Anggota.nama_lengkap,
        email: M_Anggota.email,
      })
      .from(M_Anggota)
      .where(and(eq(M_Anggota.status, 'aktif'), isNull(M_Anggota.deleted_at)))
      .orderBy(asc(M_Anggota.nama_lengkap)),
    periode
      ? db
          .select({
            id_perisai: T_Kepengurusan.id_perisai,
            id_departemen: T_Kepengurusan.id_departemen,
            nama_departemen: M_Departemen.nama_departemen,
          })
          .from(T_Kepengurusan)
          .leftJoin(M_Departemen, eq(M_Departemen.id_departemen, T_Kepengurusan.id_departemen))
          .where(
            and(
              eq(T_Kepengurusan.id_periode, periode.id_periode),
              eq(T_Kepengurusan.status, 'aktif'),
            ),
          )
      : Promise.resolve([]),
    db
      .select({
        id_partisipasi: T_Partisipasi_Lomba.id_partisipasi,
        judul_kompetisi: T_Partisipasi_Lomba.judul_kompetisi,
        tingkat: T_Partisipasi_Lomba.tingkat,
      })
      .from(T_Partisipasi_Lomba)
      .orderBy(desc(T_Partisipasi_Lomba.updated_at))
      .limit(60),
    db
      .select({ email_tujuan: T_Notifikasi.email_tujuan })
      .from(T_Notifikasi)
      .where(
        and(eq(T_Notifikasi.jenis, EMAIL_PROBLEM_KIND), eq(T_Notifikasi.status, 'dibatalkan')),
      )
      .orderBy(desc(T_Notifikasi.created_at))
      .limit(500),
  ]);

  const partIds = participations.map((p) => p.id_partisipasi);
  const partMembers =
    partIds.length > 0
      ? await db
          .select({
            id_partisipasi: T_Partisipasi_Anggota.id_partisipasi,
            id_perisai: T_Partisipasi_Anggota.id_perisai,
          })
          .from(T_Partisipasi_Anggota)
          .where(inArray(T_Partisipasi_Anggota.id_partisipasi, partIds))
      : [];

  const membersByPart = new Map<number, string[]>();
  for (const pm of partMembers) {
    if (!pm.id_perisai) continue;
    const list = membersByPart.get(pm.id_partisipasi) ?? [];
    list.push(pm.id_perisai);
    membersByPart.set(pm.id_partisipasi, list);
  }

  const deptByPrn = new Map<string, { id: number | null; nama: string }>();
  for (const k of kepengurusan) {
    deptByPrn.set(k.id_perisai, {
      id: k.id_departemen,
      nama: k.nama_departemen ?? 'Pengurus Inti',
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
    memberPrns: membersByPart.get(p.id_partisipasi) ?? [],
  }));

  return {
    departments,
    members: memberOptions,
    participations: participationOptions,
    problemEmails: Array.from(problemSet),
  };
}

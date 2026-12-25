'use server';

import { revalidatePath } from 'next/cache';
import {
  and,
  eq,
  getDb,
  inArray,
  isNull,
  M_Anggota,
  M_Kategori_Lomba,
  M_Periode,
  T_Kepengurusan,
  T_Kompetisi,
  T_Media,
  T_Partisipasi_Anggota,
  T_Partisipasi_Berkas,
  T_Partisipasi_Lomba,
  T_Partisipasi_Tahap,
  type DbOrTx,
} from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { writeAuditLog } from '@/lib/audit';
import { checkRateLimitAsync } from '@/lib/auth/rate-limit';
import { getCurrentSession } from '@/lib/auth/session';
import { syncActiveTreatments } from '@/features/monev/evaluator';
import {
  insertNotificationsIgnoreDuplicates,
  type NotificationOutboxInput,
} from '@/features/notifikasi/outbox';
import {
  STAGE_SHORT_LABELS,
  addStageSchema,
  createParticipationSchema,
  resubmitStageSchema,
  validateStageFiles,
  type AddStageInput,
  type CreateParticipationInput,
  type ParticipationStage,
  type ResubmitStageInput,
} from './schema';

export type ParticipationActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: string };

const REPORT_LIMIT = 20;
const REPORT_WINDOW_MS = 60 * 60 * 1000; // 1 jam

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function enqueueTeamNotificationOutbox(params: {
  tx: DbOrTx;
  memberPrns: string[];
  jenis: string;
  judul: string;
  isi: string;
  tautan: string;
  dedupKey: string;
  dibuatOleh: string;
  prioritas?: number;
}) {
  const uniquePrns = Array.from(new Set(params.memberPrns.filter(Boolean)));
  if (uniquePrns.length === 0) return;

  const members = await params.tx
    .select({ id_perisai: M_Anggota.id_perisai, email: M_Anggota.email })
    .from(M_Anggota)
    .where(
      and(
        inArray(M_Anggota.id_perisai, uniquePrns),
        eq(M_Anggota.status, 'aktif'),
        isNull(M_Anggota.deleted_at),
      ),
    );

  const nowEpoch = Math.floor(Date.now() / 1000);
  const rows: NotificationOutboxInput[] = [];

  for (const m of members) {
    // Kanal portal: langsung tampil di kotak masuk
    rows.push({
      id_perisai: m.id_perisai,
      email_tujuan: null,
      kanal: 'portal',
      jenis: params.jenis,
      judul: params.judul,
      isi: params.isi,
      tautan: params.tautan,
      prioritas: params.prioritas ?? 1,
      status: 'terkirim',
      jadwal_kirim: nowEpoch,
      dikirim_pada: nowEpoch,
      dedup_key: params.dedupKey,
      dibuat_oleh: params.dibuatOleh,
      created_at: nowEpoch,
    });

    // Kanal email: masuk antrean outbox jika alamat email valid
    if (m.email && SIMPLE_EMAIL_RE.test(m.email.trim())) {
      rows.push({
        id_perisai: m.id_perisai,
        email_tujuan: m.email.trim(),
        kanal: 'email',
        jenis: params.jenis,
        judul: params.judul,
        isi: params.isi,
        tautan: params.tautan,
        prioritas: params.prioritas ?? 1,
        status: 'antre',
        jadwal_kirim: nowEpoch,
        dedup_key: params.dedupKey,
        dibuat_oleh: params.dibuatOleh,
        created_at: nowEpoch,
      });
    }
  }

  await insertNotificationsIgnoreDuplicates(params.tx, rows);
}

/**
 * Pemeriksaan duplikat non-blokir (business_rules.team.duplicate_guard):
 * jika id_kompetisi terisi dan salah satu anggota sudah ada pada partisipasi lain
 * untuk lomba yang sama, kembalikan daftar peringatan agar pengguna mengonfirmasi.
 */
export async function checkTeamDuplicateOnCompetition(
  idKompetisi: number,
  memberPrns: string[],
): Promise<ParticipationActionResult<{ conflicts: Array<{ nama: string; judul: string }> }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (!hasPermission(session.permissions, 'kompres:self:write')) {
    return { ok: false, error: 'Akun ini tidak memiliki izin melapor lomba.' };
  }

  if (!Number.isInteger(idKompetisi) || idKompetisi <= 0) {
    return { ok: true, data: { conflicts: [] } };
  }

  const allPrns = Array.from(new Set([session.idPerisai, ...memberPrns.filter(Boolean)]));
  const db = getDb();

  const existing = await db
    .select({
      nama_anggota: T_Partisipasi_Anggota.nama_anggota,
      judul_kompetisi: T_Partisipasi_Lomba.judul_kompetisi,
    })
    .from(T_Partisipasi_Anggota)
    .innerJoin(
      T_Partisipasi_Lomba,
      eq(T_Partisipasi_Lomba.id_partisipasi, T_Partisipasi_Anggota.id_partisipasi),
    )
    .where(
      and(
        inArray(T_Partisipasi_Anggota.id_perisai, allPrns),
        eq(T_Partisipasi_Lomba.id_kompetisi, idKompetisi),
      ),
    )
    .limit(10);

  return {
    ok: true,
    data: {
      conflicts: existing.map((item) => ({
        nama: item.nama_anggota,
        judul: item.judul_kompetisi,
      })),
    },
  };
}

/**
 * Buat laporan partisipasi lomba baru (wizard 5 langkah /lapor/baru).
 * Urutan pemeriksaan sesuai spec auth_rbac.rules: sesi → app_scope → izin → rate limit → Zod.
 */
export async function createParticipation(
  rawInput: CreateParticipationInput,
): Promise<ParticipationActionResult<{ id_partisipasi: number; id_tahap: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (!hasPermission(session.permissions, 'kompres:self:write')) {
    return { ok: false, error: 'Akun ini tidak memiliki izin membuat laporan lomba.' };
  }

  const rate = await checkRateLimitAsync(
    `report:${session.idAkun}`,
    REPORT_LIMIT,
    REPORT_WINDOW_MS,
  );
  if (!rate.allowed) {
    return {
      ok: false,
      error: `Batas pengiriman laporan tercapai (20 per jam). Tunggu ${rate.retryAfterSeconds} detik lalu coba lagi.`,
    };
  }

  const parsed = createParticipationSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian laporan lomba belum lengkap.';
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const db = getDb();

  const [periodeAktif] = await db
    .select({ id_periode: M_Periode.id_periode })
    .from(M_Periode)
    .where(eq(M_Periode.is_active, 1))
    .limit(1);
  if (!periodeAktif) {
    return {
      ok: false,
      error: 'Periode kepengurusan aktif belum ditetapkan. Hubungi Departemen Kompres.',
    };
  }

  // Snapshot departemen pelapor saat lapor
  const [kepengurusan] = await db
    .select({ id_departemen: T_Kepengurusan.id_departemen })
    .from(T_Kepengurusan)
    .where(
      and(
        eq(T_Kepengurusan.id_perisai, session.idPerisai),
        eq(T_Kepengurusan.id_periode, periodeAktif.id_periode),
        eq(T_Kepengurusan.status, 'aktif'),
      ),
    )
    .limit(1);

  // Salin metadata kompetisi jika dipilih dari T_Kompetisi
  let judulKompetisi = data.judul_kompetisi;
  let idKategori = data.id_kategori;
  let kategoriLain = data.kategori_lain;
  let tingkat = data.tingkat;
  let penyelenggara = data.penyelenggara;

  if (data.id_kompetisi) {
    const [comp] = await db
      .select({
        id_kompetisi: T_Kompetisi.id_kompetisi,
        nama_kompetisi: T_Kompetisi.nama_kompetisi,
        id_kategori: T_Kompetisi.id_kategori,
        kategori: T_Kompetisi.kategori,
        tingkat: T_Kompetisi.tingkat,
        penyelenggara: T_Kompetisi.penyelenggara,
      })
      .from(T_Kompetisi)
      .where(eq(T_Kompetisi.id_kompetisi, data.id_kompetisi))
      .limit(1);
    if (!comp) {
      return { ok: false, error: 'Peluang lomba yang dipilih tidak ditemukan.' };
    }
    judulKompetisi = comp.nama_kompetisi;
    idKategori = comp.id_kategori ?? data.id_kategori;
    kategoriLain = idKategori ? null : comp.kategori || data.kategori_lain || 'Lainnya';
    tingkat = (comp.tingkat as typeof data.tingkat) || data.tingkat;
    penyelenggara = comp.penyelenggara || data.penyelenggara;
  } else if (idKategori) {
    const [cat] = await db
      .select({ id_kategori: M_Kategori_Lomba.id_kategori })
      .from(M_Kategori_Lomba)
      .where(eq(M_Kategori_Lomba.id_kategori, idKategori))
      .limit(1);
    if (!cat) {
      return { ok: false, error: 'Kategori lomba yang dipilih tidak ditemukan.' };
    }
    kategoriLain = null;
  }

  // Validasi anggota tim ber-PRN harus berstatus aktif di M_Anggota
  const extraMembers: Array<{ id_perisai: string | null; nama_anggota: string }> = [];
  if (data.jenis_peserta === 'tim') {
    const seenPrn = new Set<string>([session.idPerisai]);
    const prnsToVerify: string[] = [];

    for (const member of data.anggota) {
      if (member.id_perisai) {
        if (seenPrn.has(member.id_perisai)) continue;
        seenPrn.add(member.id_perisai);
        prnsToVerify.push(member.id_perisai);
      } else {
        extraMembers.push({ id_perisai: null, nama_anggota: member.nama_anggota });
      }
    }

    if (prnsToVerify.length > 0) {
      const activeMembers = await db
        .select({ id_perisai: M_Anggota.id_perisai, nama_lengkap: M_Anggota.nama_lengkap })
        .from(M_Anggota)
        .where(
          and(
            inArray(M_Anggota.id_perisai, prnsToVerify),
            eq(M_Anggota.status, 'aktif'),
            isNull(M_Anggota.deleted_at),
          ),
        );
      if (activeMembers.length !== prnsToVerify.length) {
        return {
          ok: false,
          error:
            'Ada anggota tim PERISAI yang tidak ditemukan atau tidak berstatus aktif. Periksa daftar anggota tim.',
        };
      }
      for (const m of activeMembers) {
        extraMembers.push({ id_perisai: m.id_perisai, nama_anggota: m.nama_lengkap });
      }
    }

    if (extraMembers.length === 0) {
      return {
        ok: false,
        error: 'Tambahkan minimal satu rekan tim selain diri Anda untuk lomba beregu.',
      };
    }
  }

  // Pastikan seluruh berkas id_media valid di T_Media
  const mediaIds = Array.from(new Set(data.berkas.map((b) => b.id_media)));
  if (mediaIds.length > 0) {
    const foundMedia = await db
      .select({ id_media: T_Media.id_media, diunggah_oleh: T_Media.diunggah_oleh })
      .from(T_Media)
      .where(inArray(T_Media.id_media, mediaIds));
    if (foundMedia.length !== mediaIds.length) {
      return {
        ok: false,
        error: 'Sebagian berkas bukti tidak ditemukan. Unggah ulang berkas Anda lalu kirim lagi.',
      };
    }
    const unauthorizedMedia = foundMedia.some(
      (m) => m.diunggah_oleh && m.diunggah_oleh !== session.idPerisai && !session.isKompresAdmin,
    );
    if (unauthorizedMedia) {
      return { ok: false, error: 'Berkas bukti yang dilampirkan bukan milik akun Anda.' };
    }
  }

  const nowEpoch = Math.floor(Date.now() / 1000);

  const created = await db.transaction(async (tx) => {
    const [partisipasi] = await tx
      .insert(T_Partisipasi_Lomba)
      .values({
        id_kompetisi: data.id_kompetisi,
        id_periode: periodeAktif.id_periode,
        id_pelapor: session.idPerisai,
        id_departemen: kepengurusan?.id_departemen ?? null,
        jenis_peserta: data.jenis_peserta,
        judul_kompetisi: judulKompetisi,
        id_kategori: idKategori,
        kategori_lain: kategoriLain,
        tingkat,
        penyelenggara,
        judul_karya: data.judul_karya,
        tahap_tertinggi: null,
        jenis_kegiatan: data.jenis_kegiatan,
        status_partisipasi: 'berjalan',
        mode_pelaksanaan: data.mode_pelaksanaan,
        luar_kota: data.luar_kota ? 1 : 0,
        created_at: nowEpoch,
        updated_at: nowEpoch,
      })
      .returning();
    if (!partisipasi) throw new Error('CREATE_FAILED');

    // Pelapor selalu menjadi Ketua Tim (individu = 1 baris Ketua Tim)
    await tx.insert(T_Partisipasi_Anggota).values([
      {
        id_partisipasi: partisipasi.id_partisipasi,
        id_perisai: session.idPerisai,
        nama_anggota: session.namaLengkap,
        peran: 'Ketua Tim',
        created_at: nowEpoch,
      },
      ...extraMembers.map((member) => ({
        id_partisipasi: partisipasi.id_partisipasi,
        id_perisai: member.id_perisai,
        nama_anggota: member.nama_anggota,
        peran: 'Anggota',
        created_at: nowEpoch,
      })),
    ]);

    const [tahap] = await tx
      .insert(T_Partisipasi_Tahap)
      .values({
        id_partisipasi: partisipasi.id_partisipasi,
        tahap: data.tahap,
        tanggal: data.tanggal,
        kode_peringkat: data.tahap === 'pemenang' ? data.kode_peringkat : null,
        label_peringkat: data.tahap === 'pemenang' ? data.label_peringkat : null,
        status_verifikasi: 'menunggu',
        dilaporkan_oleh: session.idPerisai,
        status_poin: 'belum',
        created_at: nowEpoch,
        updated_at: nowEpoch,
      })
      .returning();
    if (!tahap) throw new Error('CREATE_STAGE_FAILED');

    if (data.berkas.length > 0) {
      await tx.insert(T_Partisipasi_Berkas).values(
        data.berkas.map((berkas, i) => ({
          id_tahap: tahap.id_tahap,
          id_media: berkas.id_media,
          jenis_berkas: berkas.jenis_berkas,
          urutan: i,
          created_at: nowEpoch,
        })),
      );
    }

    const teamPrns = [
      session.idPerisai,
      ...extraMembers.map((m) => m.id_perisai).filter((v): v is string => v !== null),
    ];

    await enqueueTeamNotificationOutbox({
      tx,
      memberPrns: teamPrns,
      jenis: 'laporan_terkirim',
      judul: `Laporan terkirim: ${judulKompetisi}`,
      isi: `Laporan tahap ${STAGE_SHORT_LABELS[data.tahap]} untuk "${judulKompetisi}" sudah diterima dan menunggu verifikasi Departemen Kompres.`,
      tautan: `/lomba-saya/${partisipasi.id_partisipasi}`,
      dedupKey: `laporan:${tahap.id_tahap}:terkirim`,
      dibuatOleh: session.idPerisai,
      prioritas: 1,
    });

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'CREATE_PARTICIPATION',
      entitas: 'partisipasi',
      idEntitas: partisipasi.id_partisipasi,
      dataLama: null,
      dataBaru: {
        judul_kompetisi: judulKompetisi,
        tingkat,
        jenis_peserta: data.jenis_peserta,
        tahap_awal: data.tahap,
        jumlah_anggota: 1 + extraMembers.length,
        jumlah_berkas: data.berkas.length,
      },
    });

    return { id_partisipasi: partisipasi.id_partisipasi, id_tahap: tahap.id_tahap };
  });

  // Jika pelapor/anggota tim sedang dalam masa Treatment H+14, laporan lomba baru langsung meluluskan Treatment
  const affectedPrns = [
    session.idPerisai,
    ...extraMembers.map((m) => m.id_perisai).filter((v): v is string => v !== null),
  ];
  await Promise.all(
    affectedPrns.map((prn) => syncActiveTreatments({ force: true, idPerisai: prn })),
  );

  revalidatePath('/');
  revalidatePath('/lomba-saya');
  revalidatePath('/monev');
  revalidatePath('/kompres');
  revalidatePath('/kompres/verifikasi');
  revalidatePath('/kompres/monev/rapor-merah');

  return { ok: true, data: created };
}

/**
 * Tambah tahap baru pada partisipasi yang sudah ada (mis. dari Submit → Finalis / Pemenang).
 */
export async function addStage(
  rawInput: AddStageInput,
): Promise<ParticipationActionResult<{ id_tahap: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (!hasPermission(session.permissions, 'kompres:self:write')) {
    return { ok: false, error: 'Akun ini tidak memiliki izin menambahkan tahap lomba.' };
  }

  const rate = await checkRateLimitAsync(
    `report:${session.idAkun}`,
    REPORT_LIMIT,
    REPORT_WINDOW_MS,
  );
  if (!rate.allowed) {
    return {
      ok: false,
      error: `Batas pengiriman laporan tercapai. Tunggu ${rate.retryAfterSeconds} detik lalu coba lagi.`,
    };
  }

  const parsed = addStageSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian tahap belum valid.';
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const db = getDb();

  const [partisipasiRows, anggotaRows, tahapRows] = await Promise.all([
    db
      .select()
      .from(T_Partisipasi_Lomba)
      .where(eq(T_Partisipasi_Lomba.id_partisipasi, data.id_partisipasi))
      .limit(1),
    db
      .select({ id_perisai: T_Partisipasi_Anggota.id_perisai })
      .from(T_Partisipasi_Anggota)
      .where(eq(T_Partisipasi_Anggota.id_partisipasi, data.id_partisipasi)),
    db
      .select({ tahap: T_Partisipasi_Tahap.tahap })
      .from(T_Partisipasi_Tahap)
      .where(eq(T_Partisipasi_Tahap.id_partisipasi, data.id_partisipasi)),
  ]);
  const partisipasi = partisipasiRows[0];

  if (!partisipasi) {
    return { ok: false, error: 'Data lomba tidak ditemukan.' };
  }

  const isMember =
    partisipasi.id_pelapor === session.idPerisai ||
    anggotaRows.some((a) => a.id_perisai === session.idPerisai);
  if (!isMember) {
    return { ok: false, error: 'Hanya pelapor atau anggota tim yang dapat menambahkan tahap.' };
  }

  if (tahapRows.some((t) => t.tahap === data.tahap)) {
    return {
      ok: false,
      error: `Tahap ${STAGE_SHORT_LABELS[data.tahap]} sudah pernah dilaporkan pada lomba ini.`,
    };
  }

  const fileCheck = validateStageFiles({
    tahap: data.tahap,
    hasKompetisi: Boolean(partisipasi.id_kompetisi),
    files: data.berkas,
  });
  if (!fileCheck.ok) {
    return { ok: false, error: fileCheck.error };
  }

  const mediaIds = Array.from(new Set(data.berkas.map((b) => b.id_media)));
  if (mediaIds.length > 0) {
    const foundMedia = await db
      .select({ id_media: T_Media.id_media })
      .from(T_Media)
      .where(inArray(T_Media.id_media, mediaIds));
    if (foundMedia.length !== mediaIds.length) {
      return {
        ok: false,
        error: 'Sebagian berkas bukti tidak ditemukan. Unggah ulang berkas Anda.',
      };
    }
  }

  const nowEpoch = Math.floor(Date.now() / 1000);

  const created = await db.transaction(async (tx) => {
    const [tahap] = await tx
      .insert(T_Partisipasi_Tahap)
      .values({
        id_partisipasi: partisipasi.id_partisipasi,
        tahap: data.tahap,
        tanggal: data.tanggal,
        kode_peringkat: data.tahap === 'pemenang' ? data.kode_peringkat : null,
        label_peringkat: data.tahap === 'pemenang' ? data.label_peringkat : null,
        status_verifikasi: 'menunggu',
        dilaporkan_oleh: session.idPerisai,
        status_poin: 'belum',
        created_at: nowEpoch,
        updated_at: nowEpoch,
      })
      .returning();
    if (!tahap) throw new Error('CREATE_STAGE_FAILED');

    if (data.berkas.length > 0) {
      await tx.insert(T_Partisipasi_Berkas).values(
        data.berkas.map((berkas, i) => ({
          id_tahap: tahap.id_tahap,
          id_media: berkas.id_media,
          jenis_berkas: berkas.jenis_berkas,
          urutan: i,
          created_at: nowEpoch,
        })),
      );
    }

    await tx
      .update(T_Partisipasi_Lomba)
      .set({ updated_at: nowEpoch })
      .where(eq(T_Partisipasi_Lomba.id_partisipasi, partisipasi.id_partisipasi));

    const teamPrns = anggotaRows
      .map((a) => a.id_perisai)
      .filter((v): v is string => v !== null);
    await enqueueTeamNotificationOutbox({
      tx,
      memberPrns: teamPrns,
      jenis: 'laporan_terkirim',
      judul: `Tahap ${STAGE_SHORT_LABELS[data.tahap]} dilaporkan: ${partisipasi.judul_kompetisi}`,
      isi: `Laporan tahap ${STAGE_SHORT_LABELS[data.tahap]} untuk "${partisipasi.judul_kompetisi}" sudah dikirim dan menunggu verifikasi Kompres.`,
      tautan: `/lomba-saya/${partisipasi.id_partisipasi}`,
      dedupKey: `laporan:${tahap.id_tahap}:terkirim`,
      dibuatOleh: session.idPerisai,
      prioritas: 1,
    });

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'ADD_STAGE',
      entitas: 'tahap',
      idEntitas: tahap.id_tahap,
      dataLama: null,
      dataBaru: {
        id_partisipasi: partisipasi.id_partisipasi,
        tahap: data.tahap,
        tanggal: data.tanggal,
        jumlah_berkas: data.berkas.length,
      },
    });

    return { id_tahap: tahap.id_tahap };
  });

  revalidatePath('/');
  revalidatePath('/lomba-saya');
  revalidatePath(`/lomba-saya/${partisipasi.id_partisipasi}`);
  revalidatePath('/kompres');
  revalidatePath('/kompres/verifikasi');

  return { ok: true, data: created };
}

/**
 * Ajukan ulang tahap yang ditolak (status_verifikasi === 'ditolak').
 * Tahap terverifikasi terkunci dan tidak bisa diedit pelapor.
 */
export async function resubmitStage(
  rawInput: ResubmitStageInput,
): Promise<ParticipationActionResult<{ id_tahap: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (!hasPermission(session.permissions, 'kompres:self:write')) {
    return { ok: false, error: 'Akun ini tidak memiliki izin memperbaiki laporan.' };
  }

  const parsed = resubmitStageSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian perbaikan belum valid.';
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const db = getDb();

  const [stageJoin] = await db
    .select({
      stage: T_Partisipasi_Tahap,
      partisipasi: T_Partisipasi_Lomba,
    })
    .from(T_Partisipasi_Tahap)
    .innerJoin(
      T_Partisipasi_Lomba,
      eq(T_Partisipasi_Lomba.id_partisipasi, T_Partisipasi_Tahap.id_partisipasi),
    )
    .where(eq(T_Partisipasi_Tahap.id_tahap, data.id_tahap))
    .limit(1);

  if (!stageJoin) {
    return { ok: false, error: 'Data tahap lomba tidak ditemukan.' };
  }

  const existingStage = stageJoin.stage;
  const partisipasi = stageJoin.partisipasi;
  const anggotaRows = await db
    .select({ id_perisai: T_Partisipasi_Anggota.id_perisai })
    .from(T_Partisipasi_Anggota)
    .where(eq(T_Partisipasi_Anggota.id_partisipasi, partisipasi.id_partisipasi));

  const isMember =
    partisipasi.id_pelapor === session.idPerisai ||
    anggotaRows.some((a) => a.id_perisai === session.idPerisai);
  if (!isMember) {
    return { ok: false, error: 'Hanya pelapor atau anggota tim yang dapat mengirim ulang tahap.' };
  }

  if (existingStage.status_verifikasi !== 'ditolak') {
    return {
      ok: false,
      error: 'Hanya tahap yang ditolak yang dapat diperbaiki dan dikirim ulang.',
    };
  }

  const stageKey = existingStage.tahap as ParticipationStage;
  if (stageKey === 'pemenang' && (!data.kode_peringkat || !data.label_peringkat)) {
    return {
      ok: false,
      error: 'Kategori dan label peringkat wajib diisi untuk tahap pemenang.',
    };
  }

  const fileCheck = validateStageFiles({
    tahap: stageKey,
    hasKompetisi: Boolean(partisipasi.id_kompetisi),
    files: data.berkas,
  });
  if (!fileCheck.ok) {
    return { ok: false, error: fileCheck.error };
  }

  const nowEpoch = Math.floor(Date.now() / 1000);

  await db.transaction(async (tx) => {
    await tx
      .update(T_Partisipasi_Tahap)
      .set({
        tanggal: data.tanggal,
        kode_peringkat: stageKey === 'pemenang' ? data.kode_peringkat : null,
        label_peringkat: stageKey === 'pemenang' ? data.label_peringkat : null,
        status_verifikasi: 'menunggu',
        catatan_verifikasi: null,
        diverifikasi_oleh: null,
        diverifikasi_pada: null,
        dilaporkan_oleh: session.idPerisai,
        updated_at: nowEpoch,
      })
      .where(eq(T_Partisipasi_Tahap.id_tahap, existingStage.id_tahap));

    await tx
      .delete(T_Partisipasi_Berkas)
      .where(eq(T_Partisipasi_Berkas.id_tahap, existingStage.id_tahap));

    if (data.berkas.length > 0) {
      await tx.insert(T_Partisipasi_Berkas).values(
        data.berkas.map((berkas, i) => ({
          id_tahap: existingStage.id_tahap,
          id_media: berkas.id_media,
          jenis_berkas: berkas.jenis_berkas,
          urutan: i,
          created_at: nowEpoch,
        })),
      );
    }

    await tx
      .update(T_Partisipasi_Lomba)
      .set({ updated_at: nowEpoch })
      .where(eq(T_Partisipasi_Lomba.id_partisipasi, partisipasi.id_partisipasi));

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'RESUBMIT_STAGE',
      entitas: 'tahap',
      idEntitas: existingStage.id_tahap,
      dataLama: {
        status_verifikasi: existingStage.status_verifikasi,
        catatan_verifikasi: existingStage.catatan_verifikasi,
      },
      dataBaru: {
        status_verifikasi: 'menunggu',
        tanggal: data.tanggal,
        jumlah_berkas: data.berkas.length,
      },
    });
  });

  revalidatePath('/');
  revalidatePath('/lomba-saya');
  revalidatePath(`/lomba-saya/${partisipasi.id_partisipasi}`);
  revalidatePath('/kompres');
  revalidatePath('/kompres/verifikasi');

  return { ok: true, data: { id_tahap: existingStage.id_tahap } };
}

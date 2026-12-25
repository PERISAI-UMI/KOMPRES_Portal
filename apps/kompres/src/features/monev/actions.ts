'use server';

import { revalidatePath } from 'next/cache';
import {
  and,
  desc,
  eq,
  getDb,
  sql,
  T_Monev_Catatan_Tim,
  T_Monev_Rapor,
  T_Monev_Respons,
  T_Monev_Sesi,
  T_Monev_Tim,
} from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { witaDateEndToEpoch } from '@/features/kompetisi/schema';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession, hasKompresDocumentAuthority } from '@/lib/auth/session';
import { invalidateCacheByPrefix } from '@/lib/cache';
import { getActivePeriodCached } from '@/lib/master-cache';
import { syncActiveTreatments } from './evaluator';
import {
  computeMonevIndicator,
  computeRaporJenis,
  createMonevSessionSchema,
  setMonevStatusSchema,
  submitMonevResponseSchema,
  updateRaporNoteSchema,
  type CreateMonevSessionInput,
  type SubmitMonevResponseInput,
} from './schema';

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Buat sesi Monev baru pada periode aktif (Kompres).
 */
export async function createMonevSession(
  rawInput: CreateMonevSessionInput,
): Promise<ActionResult<{ id_sesi: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:monev:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat membuat sesi monev.',
    };
  }

  const parsed = createMonevSessionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Isian sesi monev belum valid.' };
  }

  const periode = await getActivePeriodCached();
  if (!periode) {
    return { ok: false, error: 'Periode kepengurusan aktif belum tersedia di database.' };
  }

  const data = parsed.data;
  const nowEpoch = Math.floor(Date.now() / 1000);
  const tenggatEpoch = witaDateEndToEpoch(data.tenggat_isi_date);
  const status = data.langsung_buka ? 'dibuka' : 'draft';
  const db = getDb();

  const [existing] = await db
    .select({ id_sesi: T_Monev_Sesi.id_sesi })
    .from(T_Monev_Sesi)
    .where(
      and(
        eq(T_Monev_Sesi.id_periode, periode.id_periode),
        eq(T_Monev_Sesi.nomor_monev, data.nomor_monev),
      ),
    )
    .limit(1);
  if (existing) {
    return {
      ok: false,
      error: `Monev ke-${data.nomor_monev} untuk periode ini sudah ada. Gunakan nomor lain.`,
    };
  }

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(T_Monev_Sesi)
      .values({
        id_periode: periode.id_periode,
        nomor_monev: data.nomor_monev,
        judul: data.judul,
        tanggal_mulai: data.tanggal_mulai,
        tanggal_selesai: data.tanggal_selesai,
        tenggat_isi: tenggatEpoch,
        tenggat_treatment_hari: data.tenggat_treatment_hari,
        batas_merah_maks: data.batas_merah_maks,
        batas_kuning_maks: data.batas_kuning_maks,
        status,
        catatan: data.catatan || null,
        dibuat_oleh: session.idPerisai,
        dibuka_pada: status === 'dibuka' ? nowEpoch : null,
        created_at: nowEpoch,
        updated_at: nowEpoch,
      })
      .returning();
    if (!row) throw new Error('CREATE_FAILED');

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'CREATE_MONEV_SESSION',
      entitas: 'monev_sesi',
      idEntitas: row.id_sesi,
      dataLama: null,
      dataBaru: {
        nomor_monev: row.nomor_monev,
        judul: row.judul,
        status: row.status,
        batas_merah_maks: row.batas_merah_maks,
        batas_kuning_maks: row.batas_kuning_maks,
      },
    });

    return row;
  });

  revalidatePath('/kompres/monev');
  revalidatePath('/kompres/monev/rapor-merah');
  revalidatePath('/monev');
  return { ok: true, data: { id_sesi: created.id_sesi } };
}

/**
 * Ubah status sesi Monev (draft / dibuka / ditutup).
 */
export async function setMonevSessionStatus(rawInput: {
  id_sesi: number;
  status: 'draft' | 'dibuka' | 'ditutup';
}): Promise<ActionResult<{ id_sesi: number; status: string }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:monev:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mengubah status monev.',
    };
  }

  const parsed = setMonevStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter status sesi monev tidak valid.' };
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(T_Monev_Sesi)
    .where(eq(T_Monev_Sesi.id_sesi, parsed.data.id_sesi))
    .limit(1);
  if (!existing) {
    return { ok: false, error: 'Sesi monev tidak ditemukan.' };
  }

  const nowEpoch = Math.floor(Date.now() / 1000);
  await db.transaction(async (tx) => {
    await tx
      .update(T_Monev_Sesi)
      .set({
        status: parsed.data.status,
        dibuka_pada:
          parsed.data.status === 'dibuka' ? (existing.dibuka_pada ?? nowEpoch) : existing.dibuka_pada,
        ditutup_pada: parsed.data.status === 'ditutup' ? nowEpoch : existing.ditutup_pada,
        updated_at: nowEpoch,
      })
      .where(eq(T_Monev_Sesi.id_sesi, existing.id_sesi));

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'UPDATE_MONEV_SESSION_STATUS',
      entitas: 'monev_sesi',
      idEntitas: existing.id_sesi,
      dataLama: { status: existing.status },
      dataBaru: { status: parsed.data.status },
    });
  });

  revalidatePath('/kompres/monev');
  revalidatePath('/monev');
  return { ok: true, data: { id_sesi: existing.id_sesi, status: parsed.data.status } };
}

/**
 * Terbitkan Rapor Merah & mulai hitung mundur Treatment H+14 untuk semua pengurus aktif
 * dengan jumlah lomba <= batas_merah_maks (default 0–1 lomba) pada sesi monev tersebut.
 */
export async function generateRaporMerahForSession(
  idSesi: number,
): Promise<ActionResult<{ created: number; totalMerah: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:monev:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat menerbitkan Rapor Merah.',
    };
  }

  const db = getDb();
  const [sesi] = await db
    .select()
    .from(T_Monev_Sesi)
    .where(eq(T_Monev_Sesi.id_sesi, idSesi))
    .limit(1);
  if (!sesi) {
    return { ok: false, error: 'Sesi monev tidak ditemukan.' };
  }

  const nowEpoch = Math.floor(Date.now() / 1000);
  const tenggatTreatment = nowEpoch + sesi.tenggat_treatment_hari * 86_400;

  const candidates = await db.all<{
    id_perisai: string;
    jumlah_lomba: number | bigint;
    sudah_ada: number | bigint;
  }>(sql`
    SELECT
      m.id_perisai,
      (
        SELECT COUNT(DISTINCT p.id_partisipasi)
        FROM T_Partisipasi_Lomba p
        WHERE p.id_periode = ${sesi.id_periode}
          AND p.status_partisipasi <> 'mundur'
          AND (
            p.id_pelapor = m.id_perisai
            OR EXISTS (
              SELECT 1 FROM T_Partisipasi_Anggota pa
              WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = m.id_perisai
            )
          )
      ) AS jumlah_lomba,
      (
        SELECT COUNT(*) FROM T_Monev_Rapor r
        WHERE r.id_sesi = ${sesi.id_sesi} AND r.id_perisai = m.id_perisai
      ) AS sudah_ada
    FROM M_Anggota m
    WHERE m.status = 'aktif' AND m.deleted_at IS NULL
  `);

  const redMembers = candidates.filter((c) => Number(c.jumlah_lomba) <= sesi.batas_merah_maks);
  const toCreate = redMembers.filter((c) => Number(c.sudah_ada) === 0);

  if (toCreate.length > 0) {
    await db.transaction(async (tx) => {
      await tx
        .insert(T_Monev_Rapor)
        .values(
          toCreate.map((m) => {
            const count = Number(m.jumlah_lomba);
            return {
              id_sesi: sesi.id_sesi,
              id_periode: sesi.id_periode,
              id_perisai: m.id_perisai,
              jenis_rapor: computeRaporJenis(count),
              jumlah_lomba_awal: count,
              jumlah_lomba_terakhir: count,
              dimulai_pada: nowEpoch,
              tenggat_treatment: tenggatTreatment,
              hasil: 'dalam_treatment',
              poin_sanksi: 0,
              dibuat_oleh: session.idPerisai,
              created_at: nowEpoch,
              updated_at: nowEpoch,
            };
          }),
        )
        .onConflictDoNothing();

      await writeAuditLog({
        db: tx,
        session,
        aksi: 'GENERATE_RAPOR_MERAH',
        entitas: 'monev_rapor',
        idEntitas: sesi.id_sesi,
        dataLama: null,
        dataBaru: {
          id_sesi: sesi.id_sesi,
          dibuat: toCreate.length,
          total_merah: redMembers.length,
          tenggat_treatment: tenggatTreatment,
        },
      });
    });
  }

  revalidatePath('/kompres/monev');
  revalidatePath('/kompres/monev/rapor-merah');
  revalidatePath('/monev');
  revalidatePath('/');

  return { ok: true, data: { created: toCreate.length, totalMerah: redMembers.length } };
}

/**
 * Jalankan evaluasi Treatment H+14 sekarang (cek kelulusan atau terapkan sanksi -25 otomatis).
 */
export async function runTreatmentEvaluationNow(): Promise<
  ActionResult<{ checked: number; passed: number; sanctioned: number }>
> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:monev:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat menjalankan evaluasi.',
    };
  }

  const result = await syncActiveTreatments({ force: true });
  invalidateCacheByPrefix('points:');
  revalidatePath('/kompres/monev/rapor-merah');
  revalidatePath('/kompres/monev');
  revalidatePath('/monev');
  revalidatePath('/poin');
  revalidatePath('/');

  return { ok: true, data: result };
}

/**
 * Pengurus mengisi atau memperbarui respons Monev pada sesi yang sedang dibuka.
 * Jika indikator pengurus adalah Merah (0–1 lomba), Rapor Merah & Treatment H+14
 * langsung tercatat otomatis agar peringatan tampil di Beranda dan halaman Monev.
 */
export async function submitMonevResponse(
  rawInput: SubmitMonevResponseInput,
): Promise<ActionResult<{ id_respons: number; indikator: string; enteredTreatment: boolean }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (!hasPermission(session.permissions, 'kompres:self:write')) {
    return { ok: false, error: 'Anda tidak memiliki izin untuk mengisi monev.' };
  }

  const parsed = submitMonevResponseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Isian monev belum valid.' };
  }

  const data = parsed.data;
  const db = getDb();
  const [sesi] = await db
    .select()
    .from(T_Monev_Sesi)
    .where(eq(T_Monev_Sesi.id_sesi, data.id_sesi))
    .limit(1);
  if (!sesi || sesi.status !== 'dibuka') {
    return { ok: false, error: 'Sesi monev tidak ditemukan atau sudah ditutup.' };
  }

  const countRows = await db.all<{ cnt: number | bigint }>(sql`
    SELECT COUNT(DISTINCT p.id_partisipasi) AS cnt
    FROM T_Partisipasi_Lomba p
    WHERE p.id_periode = ${sesi.id_periode}
      AND p.status_partisipasi <> 'mundur'
      AND (
        p.id_pelapor = ${session.idPerisai}
        OR EXISTS (
          SELECT 1 FROM T_Partisipasi_Anggota pa
          WHERE pa.id_partisipasi = p.id_partisipasi AND pa.id_perisai = ${session.idPerisai}
        )
      )
  `);

  const jumlahLomba = Number(countRows[0]?.cnt ?? 0);
  const indikator = computeMonevIndicator(
    jumlahLomba,
    sesi.batas_merah_maks,
    sesi.batas_kuning_maks,
  );
  const nowEpoch = Math.floor(Date.now() / 1000);
  const tenggatTreatment = nowEpoch + sesi.tenggat_treatment_hari * 86_400;

  const saved = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(T_Monev_Respons)
      .where(
        and(
          eq(T_Monev_Respons.id_sesi, sesi.id_sesi),
          eq(T_Monev_Respons.id_perisai, session.idPerisai),
        ),
      )
      .limit(1);

    const [respons] = existing
      ? await tx
          .update(T_Monev_Respons)
          .set({
            jumlah_lomba_sistem: jumlahLomba,
            indikator,
            kendala: data.kendala,
            rencana_berikutnya: data.rencana_berikutnya,
            butuh_pendampingan: data.butuh_pendampingan ? 1 : 0,
            catatan_umum: data.catatan_umum || null,
            dikirim_pada: nowEpoch,
            updated_at: nowEpoch,
          })
          .where(eq(T_Monev_Respons.id_respons, existing.id_respons))
          .returning()
      : await tx
          .insert(T_Monev_Respons)
          .values({
            id_sesi: sesi.id_sesi,
            id_perisai: session.idPerisai,
            jumlah_lomba_sistem: jumlahLomba,
            indikator,
            kendala: data.kendala,
            rencana_berikutnya: data.rencana_berikutnya,
            butuh_pendampingan: data.butuh_pendampingan ? 1 : 0,
            catatan_umum: data.catatan_umum || null,
            dikirim_pada: nowEpoch,
            created_at: nowEpoch,
            updated_at: nowEpoch,
          })
          .returning();
    if (!respons) throw new Error('SAVE_RESPONS_FAILED');

    for (const tr of data.team_ratings) {
      await tx
        .insert(T_Monev_Tim)
        .values({
          id_respons: respons.id_respons,
          id_partisipasi: tr.id_partisipasi,
          rating_keaktifan: tr.rating_keaktifan,
          ringkasan_progres: tr.ringkasan_progres || null,
          created_at: nowEpoch,
          updated_at: nowEpoch,
        })
        .onConflictDoUpdate({
          target: [T_Monev_Tim.id_respons, T_Monev_Tim.id_partisipasi],
          set: {
            rating_keaktifan: tr.rating_keaktifan,
            ringkasan_progres: tr.ringkasan_progres || null,
            updated_at: nowEpoch,
          },
        });
    }

    if (data.catatan_sensitif.length > 0) {
      await tx.insert(T_Monev_Catatan_Tim).values({
        id_respons: respons.id_respons,
        id_partisipasi: data.id_partisipasi_sensitif ?? null,
        isi_catatan: data.catatan_sensitif,
        created_at: nowEpoch,
        updated_at: nowEpoch,
      });
    }

    let enteredTreatment = false;
    if (indikator === 'merah') {
      await tx
        .insert(T_Monev_Rapor)
        .values({
          id_sesi: sesi.id_sesi,
          id_periode: sesi.id_periode,
          id_perisai: session.idPerisai,
          jenis_rapor: computeRaporJenis(jumlahLomba),
          jumlah_lomba_awal: jumlahLomba,
          jumlah_lomba_terakhir: jumlahLomba,
          dimulai_pada: nowEpoch,
          tenggat_treatment: tenggatTreatment,
          hasil: 'dalam_treatment',
          poin_sanksi: 0,
          dibuat_oleh: null,
          created_at: nowEpoch,
          updated_at: nowEpoch,
        })
        .onConflictDoNothing();
      enteredTreatment = true;
    }

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'SUBMIT_MONEV_RESPONSE',
      entitas: 'monev_respons',
      idEntitas: respons.id_respons,
      dataLama: null,
      dataBaru: {
        id_sesi: sesi.id_sesi,
        jumlah_lomba_sistem: jumlahLomba,
        indikator,
        entered_treatment: enteredTreatment,
      },
    });

    return { id_respons: respons.id_respons, indikator, enteredTreatment };
  });

  revalidatePath('/monev');
  revalidatePath('/kompres/monev');
  revalidatePath('/kompres/monev/rapor-merah');
  revalidatePath('/');

  return { ok: true, data: saved };
}

/**
 * Membuka catatan sensitif monev (dibatasi izin `kompres:monev:sensitive` dan diaudit setiap akses).
 */
export async function readSensitiveMonevNote(
  idRespons: number,
): Promise<ActionResult<{ notes: Array<{ id_catatan: number; isi_catatan: string; created_at: number }> }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:monev:sensitive')
  ) {
    return {
      ok: false,
      error: 'Anda tidak memiliki izin membuka catatan sensitif monev.',
    };
  }

  const db = getDb();
  const notes = await db
    .select({
      id_catatan: T_Monev_Catatan_Tim.id_catatan,
      isi_catatan: T_Monev_Catatan_Tim.isi_catatan,
      created_at: T_Monev_Catatan_Tim.created_at,
    })
    .from(T_Monev_Catatan_Tim)
    .where(eq(T_Monev_Catatan_Tim.id_respons, idRespons))
    .orderBy(desc(T_Monev_Catatan_Tim.created_at));

  await writeAuditLog({
    db,
    session,
    aksi: 'READ_MONEV_SENSITIVE',
    entitas: 'monev_catatan_tim',
    idEntitas: idRespons,
    dataLama: null,
    dataBaru: { id_respons: idRespons, jumlah_catatan: notes.length },
  });

  return { ok: true, data: { notes } };
}

/**
 * Simpan catatan tindak lanjut pada Rapor Merah.
 */
export async function updateRaporMerahNote(rawInput: {
  id_rapor: number;
  catatan: string;
}): Promise<ActionResult<{ id_rapor: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }
  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:monev:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mengubah catatan rapor.',
    };
  }

  const parsed = updateRaporNoteSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Catatan tidak valid.' };
  }

  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);
  await db
    .update(T_Monev_Rapor)
    .set({ catatan: parsed.data.catatan || null, updated_at: nowEpoch })
    .where(eq(T_Monev_Rapor.id_rapor, parsed.data.id_rapor));

  revalidatePath('/kompres/monev/rapor-merah');
  return { ok: true, data: { id_rapor: parsed.data.id_rapor } };
}

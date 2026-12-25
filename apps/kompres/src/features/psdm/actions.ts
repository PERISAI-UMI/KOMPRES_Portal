'use server';

import { revalidatePath } from 'next/cache';
import {
  and,
  asc,
  desc,
  eq,
  getDb,
  inArray,
  isNull,
  M_Anggota,
  T_Partisipasi_Anggota,
  T_Partisipasi_Lomba,
  T_Partisipasi_Tahap,
  T_Poin_Lomba,
} from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { STAGE_SHORT_LABELS, type ParticipationStage } from '@/features/partisipasi/schema';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession } from '@/lib/auth/session';
import { invalidatePointsCache } from '@/lib/master-cache';
import {
  insertNotificationsIgnoreDuplicates,
  type NotificationOutboxInput,
} from '@/features/notifikasi/outbox';
import { buildPsdmPointsPlan, setCustomPointsSchema, type SetCustomPointsInput } from './schema';

export type PsdmActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Penetapan poin khusus oleh PSDM untuk tahap berstatus 'menunggu_penetapan' (LAINNYA_PSDM).
 * Urutan pemeriksaan: sesi → app_scope → izin kompres:points:set → Zod → transaksi atomik.
 */
export async function setCustomPoints(
  rawInput: SetCustomPointsInput,
): Promise<PsdmActionResult<{ id_tahap: number; recipientsCount: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }

  if (!hasPermission(session.permissions, 'kompres:points:set')) {
    return {
      ok: false,
      error: 'Hanya pengurus PSDM yang berwenang menetapkan poin khusus.',
    };
  }

  const parsed = setCustomPointsSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian penetapan poin belum valid.';
    return { ok: false, error: first };
  }

  const { id_tahap, poin, alasan } = parsed.data;
  const db = getDb();

  const [stageRow] = await db
    .select({
      id_tahap: T_Partisipasi_Tahap.id_tahap,
      tahap: T_Partisipasi_Tahap.tahap,
      status_verifikasi: T_Partisipasi_Tahap.status_verifikasi,
      status_poin: T_Partisipasi_Tahap.status_poin,
      id_capaian: T_Partisipasi_Tahap.id_capaian,
      id_partisipasi: T_Partisipasi_Lomba.id_partisipasi,
      id_periode: T_Partisipasi_Lomba.id_periode,
      judul_kompetisi: T_Partisipasi_Lomba.judul_kompetisi,
    })
    .from(T_Partisipasi_Tahap)
    .innerJoin(
      T_Partisipasi_Lomba,
      eq(T_Partisipasi_Lomba.id_partisipasi, T_Partisipasi_Tahap.id_partisipasi),
    )
    .where(eq(T_Partisipasi_Tahap.id_tahap, id_tahap))
    .limit(1);

  if (!stageRow) {
    return { ok: false, error: 'Tahap lomba yang dipilih tidak ditemukan.' };
  }

  if (
    stageRow.status_verifikasi !== 'terverifikasi' ||
    stageRow.status_poin !== 'menunggu_penetapan'
  ) {
    return {
      ok: false,
      error:
        'Hanya tahap terverifikasi berstatus menunggu penetapan yang dapat ditetapkan poinnya.',
    };
  }

  const anggotaTim = await db
    .select({
      id_perisai: T_Partisipasi_Anggota.id_perisai,
      nama_anggota: T_Partisipasi_Anggota.nama_anggota,
      peran: T_Partisipasi_Anggota.peran,
    })
    .from(T_Partisipasi_Anggota)
    .where(eq(T_Partisipasi_Anggota.id_partisipasi, stageRow.id_partisipasi))
    .orderBy(desc(T_Partisipasi_Anggota.peran), asc(T_Partisipasi_Anggota.id_partisipasi_anggota));

  const stageKey = stageRow.tahap as ParticipationStage;
  const nowEpoch = Math.floor(Date.now() / 1000);

  const plan = buildPsdmPointsPlan({
    poin,
    alasan,
    judulKompetisi: stageRow.judul_kompetisi,
    members: anggotaTim.map((m) => ({
      id_perisai: m.id_perisai,
      nama_anggota: m.nama_anggota,
      peran: m.peran,
    })),
  });

  try {
    await db.transaction(async (tx) => {
      // CAS guard: hanya satu request yang boleh mengambil tahap ini.
      const claimed = await tx
        .update(T_Partisipasi_Tahap)
        .set({ updated_at: nowEpoch })
        .where(
          and(
            eq(T_Partisipasi_Tahap.id_tahap, stageRow.id_tahap),
            eq(T_Partisipasi_Tahap.status_verifikasi, 'terverifikasi'),
            eq(T_Partisipasi_Tahap.status_poin, 'menunggu_penetapan'),
          ),
        )
        .returning({ id_tahap: T_Partisipasi_Tahap.id_tahap });
      if (claimed.length !== 1) {
        throw new Error('POINTS_ALREADY_SETTLED');
      }

      if (plan.entries.length > 0) {
        await tx.insert(T_Poin_Lomba).values(
          plan.entries.map((entry) => ({
            id_perisai: entry.id_perisai,
            id_periode: stageRow.id_periode,
            id_partisipasi: stageRow.id_partisipasi,
            id_tahap: stageRow.id_tahap,
            id_capaian: stageRow.id_capaian,
            jenis_poin: 'penetapan_psdm',
            poin_didapat: entry.poin_didapat,
            keterangan: entry.keterangan,
            dicatat_oleh: session.idPerisai,
            created_at: nowEpoch,
          })),
        );
      }

      await tx
        .update(T_Partisipasi_Tahap)
        .set({
          status_poin: plan.status_poin,
          updated_at: nowEpoch,
        })
        .where(eq(T_Partisipasi_Tahap.id_tahap, stageRow.id_tahap));

      // Kirim notifikasi portal & outbox email ke anggota tim ber-PRN
      const prns = Array.from(
        new Set(anggotaTim.map((m) => m.id_perisai).filter((v): v is string => v !== null)),
      );
      if (prns.length > 0) {
        const members = await tx
          .select({ id_perisai: M_Anggota.id_perisai, email: M_Anggota.email })
          .from(M_Anggota)
          .where(
            and(
              inArray(M_Anggota.id_perisai, prns),
              eq(M_Anggota.status, 'aktif'),
              isNull(M_Anggota.deleted_at),
            ),
          );

        const dedupKey = `psdm-poin:${stageRow.id_tahap}`;
        const judul = `Poin ditetapkan PSDM: ${stageRow.judul_kompetisi}`;
        const isi =
          poin > 0
            ? `PSDM menetapkan +${poin} poin untuk tahap ${STAGE_SHORT_LABELS[stageKey]} pada "${stageRow.judul_kompetisi}" dengan catatan: ${alasan}.`
            : `PSDM menetapkan 0 poin untuk tahap ${STAGE_SHORT_LABELS[stageKey]} pada "${stageRow.judul_kompetisi}" dengan catatan: ${alasan}.`;

        const notificationRows: NotificationOutboxInput[] = [];
        for (const m of members) {
          notificationRows.push({
            id_perisai: m.id_perisai,
            email_tujuan: null,
            kanal: 'portal',
            jenis: 'penetapan_poin_psdm',
            judul,
            isi,
            tautan: `/lomba-saya/${stageRow.id_partisipasi}`,
            prioritas: 1,
            status: 'terkirim',
            jadwal_kirim: nowEpoch,
            dikirim_pada: nowEpoch,
            dedup_key: dedupKey,
            dibuat_oleh: session.idPerisai,
            created_at: nowEpoch,
          });

          if (m.email && SIMPLE_EMAIL_RE.test(m.email.trim())) {
            notificationRows.push({
              id_perisai: m.id_perisai,
              email_tujuan: m.email.trim().toLowerCase(),
              kanal: 'email',
              jenis: 'penetapan_poin_psdm',
              judul,
              isi,
              tautan: `/lomba-saya/${stageRow.id_partisipasi}`,
              prioritas: 1,
              status: 'antre',
              jadwal_kirim: nowEpoch,
              dedup_key: dedupKey,
              dibuat_oleh: session.idPerisai,
              created_at: nowEpoch,
            });
          }
        }
        await insertNotificationsIgnoreDuplicates(tx, notificationRows);
      }

      await writeAuditLog({
        db: tx,
        session,
        aksi: 'SET_CUSTOM_POINTS',
        entitas: 'tahap',
        idEntitas: stageRow.id_tahap,
        dataLama: { status_poin: stageRow.status_poin },
        dataBaru: {
          status_poin: plan.status_poin,
          poin_per_anggota: poin,
          jumlah_penerima: plan.entries.length,
          alasan,
        },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'POINTS_ALREADY_SETTLED') {
      return {
        ok: false,
        error:
          'Poin tahap ini sudah ditetapkan oleh proses lain. Muat ulang halaman untuk melihat status terbaru.',
      };
    }
    throw error;
  }

  invalidatePointsCache();
  revalidatePath('/');
  revalidatePath('/poin');
  revalidatePath('/lomba-saya');
  revalidatePath(`/lomba-saya/${stageRow.id_partisipasi}`);
  revalidatePath('/psdm/penetapan-poin');

  return {
    ok: true,
    data: { id_tahap: stageRow.id_tahap, recipientsCount: plan.entries.length },
  };
}

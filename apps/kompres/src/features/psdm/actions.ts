'use server';

import { revalidatePath } from 'next/cache';
import { getDb, type Prisma } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { STAGE_SHORT_LABELS, type ParticipationStage } from '@/features/partisipasi/schema';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession } from '@/lib/auth/session';
import { invalidatePointsCache } from '@/lib/master-cache';
import { insertNotificationsIgnoreDuplicates } from '@/features/notifikasi/outbox';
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

  const stage = await db.t_Partisipasi_Tahap.findUnique({
    where: { id_tahap },
    include: {
      T_Partisipasi_Lomba: {
        include: {
          T_Partisipasi_Anggota: {
            orderBy: [{ peran: 'desc' }, { id_partisipasi_anggota: 'asc' }],
          },
        },
      },
    },
  });

  if (!stage) {
    return { ok: false, error: 'Tahap lomba yang dipilih tidak ditemukan.' };
  }

  if (stage.status_verifikasi !== 'terverifikasi' || stage.status_poin !== 'menunggu_penetapan') {
    return {
      ok: false,
      error:
        'Hanya tahap terverifikasi berstatus menunggu penetapan yang dapat ditetapkan poinnya.',
    };
  }

  const partisipasi = stage.T_Partisipasi_Lomba;
  const stageKey = stage.tahap as ParticipationStage;
  const nowEpoch = Math.floor(Date.now() / 1000);

  const plan = buildPsdmPointsPlan({
    poin,
    alasan,
    judulKompetisi: partisipasi.judul_kompetisi,
    members: partisipasi.T_Partisipasi_Anggota.map((m) => ({
      id_perisai: m.id_perisai,
      nama_anggota: m.nama_anggota,
      peran: m.peran,
    })),
  });

  try {
    await db.$transaction(async (tx) => {
      // CAS guard: hanya satu request yang boleh mengambil tahap ini.
      // Pemeriksaan di luar transaksi tetap dipakai untuk UX, tetapi bukan
      // pengaman concurrency karena dua request dapat membaca status yang sama.
      const claimed = await tx.t_Partisipasi_Tahap.updateMany({
        where: {
          id_tahap: stage.id_tahap,
          status_verifikasi: 'terverifikasi',
          status_poin: 'menunggu_penetapan',
        },
        data: { updated_at: nowEpoch },
      });
      if (claimed.count !== 1) {
        throw new Error('POINTS_ALREADY_SETTLED');
      }

      await tx.t_Poin_Lomba.createMany({
        data: plan.entries.map((entry) => ({
          id_perisai: entry.id_perisai,
          id_periode: partisipasi.id_periode,
          id_partisipasi: partisipasi.id_partisipasi,
          id_tahap: stage.id_tahap,
          id_capaian: stage.id_capaian,
          jenis_poin: 'penetapan_psdm',
          poin_didapat: entry.poin_didapat,
          keterangan: entry.keterangan,
          dicatat_oleh: session.idPerisai,
          created_at: nowEpoch,
        })),
      });

      await tx.t_Partisipasi_Tahap.update({
        where: { id_tahap: stage.id_tahap },
        data: {
          status_poin: plan.status_poin,
          updated_at: nowEpoch,
        },
      });

      // Kirim notifikasi portal & outbox email ke anggota tim ber-PRN
      const prns = Array.from(
        new Set(
          partisipasi.T_Partisipasi_Anggota.map((m) => m.id_perisai).filter(
            (v): v is string => v !== null,
          ),
        ),
      );
      if (prns.length > 0) {
        const members = await tx.m_Anggota.findMany({
          where: { id_perisai: { in: prns }, status: 'aktif', deleted_at: null },
          select: { id_perisai: true, email: true },
        });

        const dedupKey = `psdm-poin:${stage.id_tahap}`;
        const judul = `Poin ditetapkan PSDM: ${partisipasi.judul_kompetisi}`;
        const isi =
          poin > 0
            ? `PSDM menetapkan +${poin} poin untuk tahap ${STAGE_SHORT_LABELS[stageKey]} pada "${partisipasi.judul_kompetisi}" dengan catatan: ${alasan}.`
            : `PSDM menetapkan 0 poin untuk tahap ${STAGE_SHORT_LABELS[stageKey]} pada "${partisipasi.judul_kompetisi}" dengan catatan: ${alasan}.`;

        const notificationRows: Prisma.T_NotifikasiCreateManyInput[] = [];
        for (const m of members) {
          notificationRows.push({
            id_perisai: m.id_perisai,
            email_tujuan: null,
            kanal: 'portal',
            jenis: 'penetapan_poin_psdm',
            judul,
            isi,
            tautan: `/lomba-saya/${partisipasi.id_partisipasi}`,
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
              tautan: `/lomba-saya/${partisipasi.id_partisipasi}`,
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
        idEntitas: stage.id_tahap,
        dataLama: { status_poin: stage.status_poin },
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
  revalidatePath(`/lomba-saya/${partisipasi.id_partisipasi}`);
  revalidatePath('/psdm/penetapan-poin');

  return {
    ok: true,
    data: { id_tahap: stage.id_tahap, recipientsCount: plan.entries.length },
  };
}

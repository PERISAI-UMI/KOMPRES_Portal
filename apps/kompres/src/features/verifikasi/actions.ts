'use server';

import { revalidatePath } from 'next/cache';
import { getDb, type Prisma } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { BONUS_KETUA_TIM_POIN } from '@/features/capaian/schema';
import { STAGE_SHORT_LABELS, type ParticipationStage } from '@/features/partisipasi/schema';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession, hasKompresDocumentAuthority } from '@/lib/auth/session';
import { invalidatePointsCache } from '@/lib/master-cache';
import { insertNotificationsIgnoreDuplicates } from '@/features/notifikasi/outbox';
import {
  buildPrestasiPayload,
  computeHighestVerifiedStage,
  computeStagePointsPlan,
  isVerifierInvolved,
} from './rules';
import { verifyStageSchema, type VerifyStageInput } from './schema';

export type VerifyActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: string };

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function enqueueVerificationNotifications(params: {
  tx: Prisma.TransactionClient;
  memberPrns: string[];
  jenis: string;
  judul: string;
  isiPerMember: (idPerisai: string) => string;
  tautan: string;
  dedupKey: string;
  dibuatOleh: string;
}) {
  const uniquePrns = Array.from(new Set(params.memberPrns.filter(Boolean)));
  if (uniquePrns.length === 0) return;

  const members = await params.tx.m_Anggota.findMany({
    where: { id_perisai: { in: uniquePrns }, status: 'aktif', deleted_at: null },
    select: { id_perisai: true, email: true },
  });

  const nowEpoch = Math.floor(Date.now() / 1000);

  const rows: Prisma.T_NotifikasiCreateManyInput[] = [];
  for (const m of members) {
    const isi = params.isiPerMember(m.id_perisai);

    // Kanal portal (langsung terbaca di kotak masuk)
    rows.push({
      id_perisai: m.id_perisai,
      email_tujuan: null,
      kanal: 'portal',
      jenis: params.jenis,
      judul: params.judul,
      isi,
      tautan: params.tautan,
      prioritas: 1,
      status: 'terkirim',
      jadwal_kirim: nowEpoch,
      dikirim_pada: nowEpoch,
      dedup_key: params.dedupKey,
      dibuat_oleh: params.dibuatOleh,
      created_at: nowEpoch,
    });

    // Kanal email (outbox antre)
    if (m.email && SIMPLE_EMAIL_RE.test(m.email.trim())) {
      rows.push({
        id_perisai: m.id_perisai,
        email_tujuan: m.email.trim(),
        kanal: 'email',
        jenis: params.jenis,
        judul: params.judul,
        isi,
        tautan: params.tautan,
        prioritas: 1,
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
 * Verifikasi (setujui / tolak / cabut) satu tahap partisipasi dalam satu transaksi DB atomik.
 * Urutan pemeriksaan sesuai spec auth_rbac.rules: sesi → app_scope → izin KOMPRES_ADMIN → Zod → anti self-verify.
 */
export async function verifyStage(
  rawInput: VerifyStageInput,
): Promise<VerifyActionResult<{ id_tahap: number; status: 'terverifikasi' | 'ditolak' }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }

  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:verify')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang memiliki otoritas verifikasi.',
    };
  }

  const parsed = verifyStageSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian verifikasi belum valid.';
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const db = getDb();

  const stage = await db.t_Partisipasi_Tahap.findUnique({
    where: { id_tahap: data.id_tahap },
    include: {
      T_Partisipasi_Berkas: {
        orderBy: { urutan: 'asc' },
        include: { T_Media: { select: { url: true } } },
      },
      T_Partisipasi_Lomba: {
        include: {
          M_Kategori_Lomba: { select: { nama_kategori: true } },
          T_Partisipasi_Anggota: {
            orderBy: [{ peran: 'desc' }, { id_partisipasi_anggota: 'asc' }],
          },
          T_Partisipasi_Tahap: {
            select: { id_tahap: true, tahap: true, status_verifikasi: true },
          },
        },
      },
    },
  });

  if (!stage) {
    return { ok: false, error: 'Tahap laporan yang dipilih tidak ditemukan.' };
  }

  const partisipasi = stage.T_Partisipasi_Lomba;
  const members = partisipasi.T_Partisipasi_Anggota;

  // Aturan keras: verifikator tidak boleh memverifikasi laporan yang melibatkan dirinya
  if (
    isVerifierInvolved({
      verifierPrn: session.idPerisai,
      idPelapor: partisipasi.id_pelapor,
      memberPrns: members.map((m) => m.id_perisai),
    })
  ) {
    return {
      ok: false,
      error:
        'Anda tidak dapat memverifikasi laporan yang melibatkan diri sendiri. Minta verifikator Kompres lain untuk meninjau laporan ini.',
    };
  }

  const nowEpoch = Math.floor(Date.now() / 1000);
  const stageKey = stage.tahap as ParticipationStage;
  const teamPrns = members.map((m) => m.id_perisai).filter((v): v is string => v !== null);
  const kategoriText =
    partisipasi.M_Kategori_Lomba?.nama_kategori ?? partisipasi.kategori_lain ?? null;

  if (data.keputusan === 'setujui') {
    if (stage.status_verifikasi === 'terverifikasi') {
      return {
        ok: false,
        error:
          'Tahap ini sudah diverifikasi oleh proses sebelumnya. Muat ulang halaman untuk melihat status terbaru.',
      };
    }

    const capaian = await db.m_Capaian_Lomba.findUnique({
      where: { id_capaian: data.id_capaian! },
    });
    if (!capaian || capaian.is_active !== 1) {
      return { ok: false, error: 'Capaian yang dipilih tidak tersedia atau tidak aktif.' };
    }

    try {
      await db.$transaction(async (tx) => {
        // CAS guard: status berubah menjadi terverifikasi di awal transaksi.
        // Request kedua akan memperoleh count 0 dan seluruh transaksinya
        // dibatalkan, sehingga poin/prestasi/notifikasi tidak terduplikasi.
        const claimed = await tx.t_Partisipasi_Tahap.updateMany({
          where: {
            id_tahap: stage.id_tahap,
            status_verifikasi: stage.status_verifikasi,
          },
          data: {
            status_verifikasi: 'terverifikasi',
            updated_at: nowEpoch,
          },
        });
        if (claimed.count !== 1) {
          throw new Error('STALE_VERIFICATION');
        }

        // Hapus poin tahap ini jika sebelumnya pernah diverifikasi lalu diubah
        await tx.t_Poin_Lomba.deleteMany({
          where: { id_tahap: stage.id_tahap },
        });

        const existingBonusOnOtherStage = await tx.t_Poin_Lomba.findFirst({
          where: {
            id_partisipasi: partisipasi.id_partisipasi,
            jenis_poin: 'bonus_ketua_tim',
            id_tahap: { not: stage.id_tahap },
          },
          select: { id_poin: true },
        });

        const plan = computeStagePointsPlan({
          capaian: {
            id_capaian: capaian.id_capaian,
            kode: capaian.kode,
            nama: capaian.nama,
            poin: capaian.poin,
          },
          jenisPeserta: partisipasi.jenis_peserta,
          judulKompetisi: partisipasi.judul_kompetisi,
          members,
          alreadyHasTeamLeaderBonus: Boolean(existingBonusOnOtherStage),
        });

        await tx.t_Partisipasi_Tahap.update({
          where: { id_tahap: stage.id_tahap },
          data: {
            status_verifikasi: 'terverifikasi',
            id_capaian: capaian.id_capaian,
            status_poin: plan.status_poin,
            catatan_verifikasi: data.catatan_verifikasi,
            diverifikasi_oleh: session.idPerisai,
            diverifikasi_pada: nowEpoch,
            updated_at: nowEpoch,
          },
        });

        await tx.t_Poin_Lomba.createMany({
          data: plan.entries.map((entry) => ({
            id_perisai: entry.id_perisai,
            id_periode: partisipasi.id_periode,
            id_partisipasi: partisipasi.id_partisipasi,
            id_tahap: stage.id_tahap,
            id_capaian: entry.jenis_poin === 'capaian' ? capaian.id_capaian : null,
            jenis_poin: entry.jenis_poin,
            poin_didapat: entry.poin_didapat,
            keterangan: entry.keterangan,
            dicatat_oleh: session.idPerisai,
            created_at: nowEpoch,
          })),
        });

        const updatedStages = partisipasi.T_Partisipasi_Tahap.map((s) =>
          s.id_tahap === stage.id_tahap ? { ...s, status_verifikasi: 'terverifikasi' } : s,
        );
        const highest = computeHighestVerifiedStage(updatedStages);

        await tx.t_Partisipasi_Lomba.update({
          where: { id_partisipasi: partisipasi.id_partisipasi },
          data: {
            tahap_tertinggi: highest,
            status_partisipasi:
              stageKey === 'pemenang' ? 'selesai' : partisipasi.status_partisipasi,
            updated_at: nowEpoch,
          },
        });

        // Buat atau perbarui T_Prestasi + T_Prestasi_Anggota otomatis saat pemenang terverifikasi
        if (stageKey === 'pemenang') {
          const prestasiPayload = buildPrestasiPayload({
            id_partisipasi: partisipasi.id_partisipasi,
            judul_kompetisi: partisipasi.judul_kompetisi,
            judul_karya: partisipasi.judul_karya,
            kategori: kategoriText,
            tingkat: partisipasi.tingkat,
            penyelenggara: partisipasi.penyelenggara,
            label_peringkat: stage.label_peringkat,
            tanggal: stage.tanggal,
            members,
            berkas: stage.T_Partisipasi_Berkas.map((b) => ({
              jenis_berkas: b.jenis_berkas,
              url: b.T_Media.url,
            })),
          });

          if (prestasiPayload) {
            const existingPrestasi = await tx.t_Prestasi.findUnique({
              where: { id_partisipasi: partisipasi.id_partisipasi },
              select: { id_prestasi: true },
            });

            let idPrestasi: number;
            if (existingPrestasi) {
              await tx.t_Prestasi.update({
                where: { id_prestasi: existingPrestasi.id_prestasi },
                data: {
                  id_perisai: prestasiPayload.id_perisai,
                  nama_kompetisi: prestasiPayload.nama_kompetisi,
                  judul_karya: prestasiPayload.judul_karya,
                  kategori: prestasiPayload.kategori,
                  tingkat: prestasiPayload.tingkat,
                  peringkat: prestasiPayload.peringkat,
                  tahun: prestasiPayload.tahun,
                  penyelenggara: prestasiPayload.penyelenggara,
                  foto_dokumentasi: prestasiPayload.foto_dokumentasi,
                  link_sertifikat: prestasiPayload.link_sertifikat,
                  updated_at: nowEpoch,
                },
              });
              idPrestasi = existingPrestasi.id_prestasi;
              await tx.t_Prestasi_Anggota.deleteMany({
                where: { id_prestasi: idPrestasi },
              });
            } else {
              const createdPrestasi = await tx.t_Prestasi.create({
                data: {
                  id_perisai: prestasiPayload.id_perisai,
                  nama_kompetisi: prestasiPayload.nama_kompetisi,
                  judul_karya: prestasiPayload.judul_karya,
                  kategori: prestasiPayload.kategori,
                  tingkat: prestasiPayload.tingkat,
                  peringkat: prestasiPayload.peringkat,
                  tahun: prestasiPayload.tahun,
                  penyelenggara: prestasiPayload.penyelenggara,
                  foto_dokumentasi: prestasiPayload.foto_dokumentasi,
                  link_sertifikat: prestasiPayload.link_sertifikat,
                  id_partisipasi: prestasiPayload.id_partisipasi,
                  created_at: nowEpoch,
                  updated_at: nowEpoch,
                },
                select: { id_prestasi: true },
              });
              idPrestasi = createdPrestasi.id_prestasi;
            }

            await tx.t_Prestasi_Anggota.createMany({
              data: prestasiPayload.anggota.map((member) => ({
                id_prestasi: idPrestasi,
                id_perisai: member.id_perisai,
                nama_anggota: member.nama_anggota,
                peran: member.peran,
                created_at: nowEpoch,
              })),
            });
          }
        }

        // Outbox notifikasi ke semua anggota tim ber-PRN dengan rincian poin per orang
        await enqueueVerificationNotifications({
          tx,
          memberPrns: teamPrns,
          jenis: 'verifikasi_disetujui',
          judul: `Tahap ${STAGE_SHORT_LABELS[stageKey]} disetujui: ${partisipasi.judul_kompetisi}`,
          isiPerMember: (prn) => {
            const memberTotal = plan.entries
              .filter((e) => e.id_perisai === prn)
              .reduce((sum, e) => sum + e.poin_didapat, 0);
            if (plan.status_poin === 'menunggu_penetapan') {
              return `Tahap ${STAGE_SHORT_LABELS[stageKey]} untuk "${partisipasi.judul_kompetisi}" telah disetujui Kompres. Poin menunggu penetapan PSDM${memberTotal > 0 ? ` (+${memberTotal} bonus Ketua Tim telah ditambahkan)` : ''}.`;
            }
            if (memberTotal > 0) {
              return `Tahap ${STAGE_SHORT_LABELS[stageKey]} untuk "${partisipasi.judul_kompetisi}" telah disetujui Kompres. Anda memperoleh +${memberTotal} poin.`;
            }
            return `Tahap ${STAGE_SHORT_LABELS[stageKey]} untuk "${partisipasi.judul_kompetisi}" telah diverifikasi Kompres.`;
          },
          tautan: `/lomba-saya/${partisipasi.id_partisipasi}`,
          dedupKey: `verifikasi:${stage.id_tahap}:terverifikasi:${nowEpoch}`,
          dibuatOleh: session.idPerisai,
        });

        await writeAuditLog({
          db: tx,
          session,
          aksi: 'VERIFY_STAGE',
          entitas: 'tahap',
          idEntitas: stage.id_tahap,
          dataLama: {
            status_verifikasi: stage.status_verifikasi,
            id_capaian: stage.id_capaian,
            status_poin: stage.status_poin,
          },
          dataBaru: {
            status_verifikasi: 'terverifikasi',
            id_capaian: capaian.id_capaian,
            kode_capaian: capaian.kode,
            status_poin: plan.status_poin,
            total_poin_dibagikan: plan.totalPoinDibagikan,
            jumlah_baris_poin: plan.entries.length,
          },
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'STALE_VERIFICATION') {
        return {
          ok: false,
          error:
            'Tahap ini sudah diproses oleh verifikator lain. Muat ulang halaman untuk melihat status terbaru.',
        };
      }
      throw error;
    }

    invalidatePointsCache();
    revalidatePath('/');
    revalidatePath('/lomba-saya');
    revalidatePath(`/lomba-saya/${partisipasi.id_partisipasi}`);
    revalidatePath('/poin');
    revalidatePath('/kompres');
    revalidatePath('/kompres/verifikasi');
    revalidatePath(`/kompres/verifikasi/${stage.id_tahap}`);
    revalidatePath('/psdm/penetapan-poin');

    return { ok: true, data: { id_tahap: stage.id_tahap, status: 'terverifikasi' } };
  }

  // keputusan === 'tolak' (menolak tahap menunggu ATAU mencabut verifikasi tahap terverifikasi)
  if (stage.status_verifikasi === 'ditolak') {
    return {
      ok: false,
      error:
        'Tahap ini sudah ditolak oleh proses sebelumnya. Muat ulang halaman untuk melihat status terbaru.',
    };
  }

  try {
    await db.$transaction(async (tx) => {
      const claimed = await tx.t_Partisipasi_Tahap.updateMany({
        where: {
          id_tahap: stage.id_tahap,
          status_verifikasi: stage.status_verifikasi,
        },
        data: {
          status_verifikasi: 'ditolak',
          updated_at: nowEpoch,
        },
      });
      if (claimed.count !== 1) {
        throw new Error('STALE_VERIFICATION');
      }

      const bonusOnThisStage = await tx.t_Poin_Lomba.findFirst({
        where: {
          id_tahap: stage.id_tahap,
          jenis_poin: 'bonus_ketua_tim',
        },
        select: { id_perisai: true, keterangan: true },
      });

      await tx.t_Poin_Lomba.deleteMany({
        where: { id_tahap: stage.id_tahap },
      });

      await tx.t_Partisipasi_Tahap.update({
        where: { id_tahap: stage.id_tahap },
        data: {
          status_verifikasi: 'ditolak',
          catatan_verifikasi: data.catatan_verifikasi,
          id_capaian: null,
          status_poin: 'belum',
          diverifikasi_oleh: session.idPerisai,
          diverifikasi_pada: nowEpoch,
          updated_at: nowEpoch,
        },
      });

      const updatedStages = partisipasi.T_Partisipasi_Tahap.map((s) =>
        s.id_tahap === stage.id_tahap ? { ...s, status_verifikasi: 'ditolak' } : s,
      );
      const otherVerifiedStage = updatedStages.find(
        (s) => s.id_tahap !== stage.id_tahap && s.status_verifikasi === 'terverifikasi',
      );

      // Jika bonus ketua tim menempel di tahap ini tapi masih ada tahap lain yang terverifikasi, pindahkan ke tahap itu
      if (bonusOnThisStage && otherVerifiedStage) {
        await tx.t_Poin_Lomba.create({
          data: {
            id_perisai: bonusOnThisStage.id_perisai,
            id_periode: partisipasi.id_periode,
            id_partisipasi: partisipasi.id_partisipasi,
            id_tahap: otherVerifiedStage.id_tahap,
            id_capaian: null,
            jenis_poin: 'bonus_ketua_tim',
            poin_didapat: BONUS_KETUA_TIM_POIN,
            keterangan: bonusOnThisStage.keterangan,
            dicatat_oleh: session.idPerisai,
            created_at: nowEpoch,
          },
        });
      }

      // Jika tahap pemenang ditolak/dicabut, hapus T_Prestasi terkait
      if (stageKey === 'pemenang') {
        await tx.t_Prestasi.deleteMany({
          where: { id_partisipasi: partisipasi.id_partisipasi },
        });
      }

      const highest = computeHighestVerifiedStage(updatedStages);
      await tx.t_Partisipasi_Lomba.update({
        where: { id_partisipasi: partisipasi.id_partisipasi },
        data: {
          tahap_tertinggi: highest,
          status_partisipasi:
            stageKey === 'pemenang' && partisipasi.status_partisipasi === 'selesai'
              ? 'berjalan'
              : partisipasi.status_partisipasi,
          updated_at: nowEpoch,
        },
      });

      await enqueueVerificationNotifications({
        tx,
        memberPrns: teamPrns,
        jenis: 'verifikasi_ditolak',
        judul: `Tahap ${STAGE_SHORT_LABELS[stageKey]} perlu diperbaiki: ${partisipasi.judul_kompetisi}`,
        isiPerMember: () =>
          `Tahap ${STAGE_SHORT_LABELS[stageKey]} untuk "${partisipasi.judul_kompetisi}" ditolak dengan catatan: ${data.catatan_verifikasi}. Perbaiki dan kirim ulang melalui halaman detail lomba.`,
        tautan: `/lomba-saya/${partisipasi.id_partisipasi}`,
        dedupKey: `verifikasi:${stage.id_tahap}:ditolak:${nowEpoch}`,
        dibuatOleh: session.idPerisai,
      });

      await writeAuditLog({
        db: tx,
        session,
        aksi: 'REJECT_STAGE',
        entitas: 'tahap',
        idEntitas: stage.id_tahap,
        dataLama: {
          status_verifikasi: stage.status_verifikasi,
          id_capaian: stage.id_capaian,
          status_poin: stage.status_poin,
        },
        dataBaru: {
          status_verifikasi: 'ditolak',
          catatan_verifikasi: data.catatan_verifikasi,
          cabut_verifikasi: stage.status_verifikasi === 'terverifikasi',
        },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'STALE_VERIFICATION') {
      return {
        ok: false,
        error:
          'Tahap ini sudah diproses oleh verifikator lain. Muat ulang halaman untuk melihat status terbaru.',
      };
    }
    throw error;
  }

  invalidatePointsCache();
  revalidatePath('/');
  revalidatePath('/lomba-saya');
  revalidatePath(`/lomba-saya/${partisipasi.id_partisipasi}`);
  revalidatePath('/poin');
  revalidatePath('/kompres');
  revalidatePath('/kompres/verifikasi');
  revalidatePath(`/kompres/verifikasi/${stage.id_tahap}`);
  revalidatePath('/psdm/penetapan-poin');

  return { ok: true, data: { id_tahap: stage.id_tahap, status: 'ditolak' } };
}

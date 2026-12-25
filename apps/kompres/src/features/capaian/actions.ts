'use server';

import { revalidatePath } from 'next/cache';
import { eq, getDb, M_Capaian_Lomba } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession, hasKompresDocumentAuthority } from '@/lib/auth/session';
import { capaianSchema, type CapaianInput } from './schema';

export type CapaianActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Tambah atau ubah katalog capaian SOP (M_Capaian_Lomba).
 * Perubahan tidak mengubah snapshot T_Poin_Lomba yang sudah diberikan sebelumnya.
 * Urutan pemeriksaan sesuai auth_rbac.rules: sesi → app_scope → izin → Zod.
 */
export async function saveCapaian(
  rawInput: CapaianInput,
): Promise<CapaianActionResult<{ id_capaian: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }

  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:capaian:manage')
  ) {
    return {
      ok: false,
      error:
        'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mengubah katalog capaian.',
    };
  }

  const parsed = capaianSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian capaian belum valid.';
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const finalPoin = data.ditetapkan_psdm ? null : data.poin;
  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);

  const [duplicate] = await db
    .select({ id_capaian: M_Capaian_Lomba.id_capaian })
    .from(M_Capaian_Lomba)
    .where(eq(M_Capaian_Lomba.kode, data.kode))
    .limit(1);
  if (duplicate && duplicate.id_capaian !== data.id_capaian) {
    return {
      ok: false,
      error: `Kode capaian "${data.kode}" sudah dipakai. Gunakan kode lain yang unik.`,
    };
  }

  const saved = await db
    .transaction(async (tx) => {
      if (data.id_capaian) {
        const [existing] = await tx
          .select()
          .from(M_Capaian_Lomba)
          .where(eq(M_Capaian_Lomba.id_capaian, data.id_capaian))
          .limit(1);
        if (!existing) throw new Error('NOT_FOUND');

        const [updated] = await tx
          .update(M_Capaian_Lomba)
          .set({
            kode: data.kode,
            nama: data.nama,
            tahap: data.tahap,
            poin: finalPoin,
            sop_ref: data.sop_ref,
            is_v1: data.is_v1 ? 1 : 0,
            hanya_kategori_utama: data.hanya_kategori_utama ? 1 : 0,
            urutan: data.urutan,
            is_active: data.is_active ? 1 : 0,
            diperbarui_oleh: session.idPerisai,
            updated_at: nowEpoch,
          })
          .where(eq(M_Capaian_Lomba.id_capaian, data.id_capaian))
          .returning();

        if (!updated) throw new Error('NOT_FOUND');

        await writeAuditLog({
          db: tx,
          session,
          aksi: 'SAVE_POINT_CATALOG',
          entitas: 'aturan_poin',
          idEntitas: updated.id_capaian,
          dataLama: {
            kode: existing.kode,
            nama: existing.nama,
            tahap: existing.tahap,
            poin: existing.poin,
            sop_ref: existing.sop_ref,
            is_v1: existing.is_v1,
            hanya_kategori_utama: existing.hanya_kategori_utama,
            urutan: existing.urutan,
            is_active: existing.is_active,
          },
          dataBaru: {
            kode: updated.kode,
            nama: updated.nama,
            tahap: updated.tahap,
            poin: updated.poin,
            sop_ref: updated.sop_ref,
            is_v1: updated.is_v1,
            hanya_kategori_utama: updated.hanya_kategori_utama,
            urutan: updated.urutan,
            is_active: updated.is_active,
          },
        });

        return updated;
      }

      const [created] = await tx
        .insert(M_Capaian_Lomba)
        .values({
          kode: data.kode,
          nama: data.nama,
          tahap: data.tahap,
          poin: finalPoin,
          sop_ref: data.sop_ref,
          is_v1: data.is_v1 ? 1 : 0,
          hanya_kategori_utama: data.hanya_kategori_utama ? 1 : 0,
          urutan: data.urutan,
          is_active: data.is_active ? 1 : 0,
          diperbarui_oleh: session.idPerisai,
          created_at: nowEpoch,
          updated_at: nowEpoch,
        })
        .returning();

      if (!created) throw new Error('CREATE_FAILED');

      await writeAuditLog({
        db: tx,
        session,
        aksi: 'SAVE_POINT_CATALOG',
        entitas: 'aturan_poin',
        idEntitas: created.id_capaian,
        dataLama: null,
        dataBaru: {
          kode: created.kode,
          nama: created.nama,
          tahap: created.tahap,
          poin: created.poin,
          sop_ref: created.sop_ref,
          is_v1: created.is_v1,
          hanya_kategori_utama: created.hanya_kategori_utama,
          urutan: created.urutan,
          is_active: created.is_active,
        },
      });

      return created;
    })
    .catch((err: unknown) => {
      if (err instanceof Error && err.message === 'NOT_FOUND') return null;
      throw err;
    });

  if (!saved) {
    return { ok: false, error: 'Capaian yang dipilih tidak ditemukan. Muat ulang halaman.' };
  }

  revalidatePath('/kompres/capaian');
  revalidatePath('/kompres/verifikasi');

  return { ok: true, data: { id_capaian: saved.id_capaian } };
}

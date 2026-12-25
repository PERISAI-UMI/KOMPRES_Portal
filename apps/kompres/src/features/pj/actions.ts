'use server';

import { revalidatePath } from 'next/cache';
import { and, eq, getDb, isNull, M_Anggota, T_PJ_Kompres } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession, hasKompresDocumentAuthority } from '@/lib/auth/session';
import { getActivePeriodCached } from '@/lib/master-cache';
import { assignPjSchema, type AssignPjInput } from './schema';

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function savePjAssignment(
  rawInput: AssignPjInput,
): Promise<ActionResult<{ id_pj: number }>> {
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
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat menetapkan PJ departemen.',
    };
  }

  const parsed = assignPjSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Isian penugasan PJ belum valid.' };
  }

  const periode = await getActivePeriodCached();
  if (!periode) {
    return { ok: false, error: 'Periode kepengurusan aktif belum tersedia.' };
  }

  const data = parsed.data;
  const db = getDb();
  const [member] = await db
    .select({ id_perisai: M_Anggota.id_perisai, nama_lengkap: M_Anggota.nama_lengkap })
    .from(M_Anggota)
    .where(
      and(
        eq(M_Anggota.id_perisai, data.id_perisai),
        eq(M_Anggota.status, 'aktif'),
        isNull(M_Anggota.deleted_at),
      ),
    )
    .limit(1);
  if (!member) {
    return { ok: false, error: 'Pengurus yang dipilih tidak ditemukan atau tidak aktif.' };
  }

  const nowEpoch = Math.floor(Date.now() / 1000);
  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(T_PJ_Kompres)
      .values({
        id_periode: periode.id_periode,
        id_perisai: member.id_perisai,
        id_departemen: data.target_type === 'departemen' ? data.id_departemen : null,
        trisula: data.target_type === 'trisula' ? data.trisula : null,
        catatan: data.catatan || null,
        ditetapkan_oleh: session.idPerisai,
        created_at: nowEpoch,
        updated_at: nowEpoch,
      })
      .returning();

    if (!row) throw new Error('CREATE_FAILED');

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'ASSIGN_PJ_KOMPRES',
      entitas: 'pj_kompres',
      idEntitas: row.id_pj,
      dataLama: null,
      dataBaru: {
        id_perisai: row.id_perisai,
        id_departemen: row.id_departemen,
        trisula: row.trisula,
      },
    });

    return row;
  });

  revalidatePath('/kompres/pj-departemen');
  return { ok: true, data: { id_pj: created.id_pj } };
}

export async function deletePjAssignment(idPj: number): Promise<ActionResult<{ id_pj: number }>> {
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
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat menghapus penugasan PJ.',
    };
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(T_PJ_Kompres)
    .where(eq(T_PJ_Kompres.id_pj, idPj))
    .limit(1);
  if (!existing) {
    return { ok: false, error: 'Penugasan PJ tidak ditemukan.' };
  }

  await db.transaction(async (tx) => {
    await tx.delete(T_PJ_Kompres).where(eq(T_PJ_Kompres.id_pj, idPj));
    await writeAuditLog({
      db: tx,
      session,
      aksi: 'DELETE_PJ_KOMPRES',
      entitas: 'pj_kompres',
      idEntitas: idPj,
      dataLama: {
        id_perisai: existing.id_perisai,
        id_departemen: existing.id_departemen,
        trisula: existing.trisula,
      },
      dataBaru: { deleted: true },
    });
  });

  revalidatePath('/kompres/pj-departemen');
  return { ok: true, data: { id_pj: idPj } };
}

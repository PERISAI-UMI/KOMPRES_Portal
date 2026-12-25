'use server';

import { revalidatePath } from 'next/cache';
import { getDb, type Prisma } from '@perisai/db';
import { hasPermission } from '@perisai/permissions';
import { writeAuditLog } from '@/lib/audit';
import { getCurrentSession, hasKompresDocumentAuthority } from '@/lib/auth/session';
import { invalidateCategoryCache, invalidateOpportunitiesCache } from '@/lib/master-cache';
import { notifyCmsRevalidate } from './revalidate';
import {
  categorySchema,
  opportunitySchema,
  slugifyCompetition,
  witaDateEndToEpoch,
  type CategoryInput,
  type OpportunityInput,
} from './schema';

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

/**
 * Tambah atau ubah kategori lomba (M_Kategori_Lomba).
 * Kategori hanya dinonaktifkan, tidak pernah dihapus agar catatan lama tetap utuh.
 * Urutan pemeriksaan sesuai spec auth_rbac.rules: sesi → app_scope → izin → Zod.
 */
export async function saveCategory(
  rawInput: CategoryInput,
): Promise<ActionResult<{ id_kategori: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }

  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'kompres:categories:manage')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mengubah kategori lomba.',
    };
  }

  const parsed = categorySchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian kategori belum valid.';
    return { ok: false, error: first };
  }

  const { id_kategori, nama_kategori, urutan, is_utama, is_active } = parsed.data;
  const db = getDb();
  const nowEpoch = Math.floor(Date.now() / 1000);

  const duplicateRows = await db.$queryRaw<Array<{ id_kategori: number }>>`
    SELECT id_kategori FROM M_Kategori_Lomba
    WHERE LOWER(nama_kategori) = LOWER(${nama_kategori})
    LIMIT 1
  `;
  const dup = duplicateRows[0];
  if (dup && dup.id_kategori !== id_kategori) {
    return {
      ok: false,
      error: `Kategori "${nama_kategori}" sudah ada. Gunakan nama lain atau ubah kategori yang tersedia.`,
    };
  }

  const saved = await db
    .$transaction(async (tx) => {
      if (id_kategori) {
        const existing = await tx.m_Kategori_Lomba.findUnique({ where: { id_kategori } });
        if (!existing) {
          throw new Error('NOT_FOUND');
        }

        const updated = await tx.m_Kategori_Lomba.update({
          where: { id_kategori },
          data: {
            nama_kategori,
            urutan,
            is_utama: is_utama ? 1 : 0,
            is_active: is_active ? 1 : 0,
            updated_at: nowEpoch,
          },
        });

        await writeAuditLog({
          db: tx,
          session,
          aksi: 'SAVE_COMPETITION_CATEGORY',
          entitas: 'kategori_lomba',
          idEntitas: updated.id_kategori,
          dataLama: {
            nama_kategori: existing.nama_kategori,
            urutan: existing.urutan,
            is_utama: existing.is_utama,
            is_active: existing.is_active,
          },
          dataBaru: {
            nama_kategori: updated.nama_kategori,
            urutan: updated.urutan,
            is_utama: updated.is_utama,
            is_active: updated.is_active,
          },
        });

        return updated;
      }

      const created = await tx.m_Kategori_Lomba.create({
        data: {
          nama_kategori,
          urutan,
          is_utama: is_utama ? 1 : 0,
          is_active: is_active ? 1 : 0,
          created_at: nowEpoch,
          updated_at: nowEpoch,
        },
      });

      await writeAuditLog({
        db: tx,
        session,
        aksi: 'SAVE_COMPETITION_CATEGORY',
        entitas: 'kategori_lomba',
        idEntitas: created.id_kategori,
        dataLama: null,
        dataBaru: {
          nama_kategori: created.nama_kategori,
          urutan: created.urutan,
          is_utama: created.is_utama,
          is_active: created.is_active,
        },
      });

      return created;
    })
    .catch((err: unknown) => {
      if (err instanceof Error && err.message === 'NOT_FOUND') return null;
      if (isUniqueConstraintError(err)) return null;
      throw err;
    });

  if (!saved) {
    return {
      ok: false,
      error: 'Kategori tidak ditemukan atau namanya sudah dipakai. Muat ulang halaman.',
    };
  }

  invalidateCategoryCache();
  invalidateOpportunitiesCache();
  revalidatePath('/kompres/kategori');
  revalidatePath('/peluang');
  revalidatePath('/lapor/baru');

  return { ok: true, data: { id_kategori: saved.id_kategori } };
}

async function resolveUniqueSlug(
  tx: Prisma.TransactionClient,
  requestedSlug: string,
  fallbackTitle: string,
  excludeId?: number,
): Promise<string> {
  const base = requestedSlug || slugifyCompetition(fallbackTitle);

  if (requestedSlug) {
    const clash = await tx.t_Kompetisi.findUnique({
      where: { slug: base },
      select: { id_kompetisi: true },
    });
    if (clash && clash.id_kompetisi !== excludeId) {
      throw new Error('SLUG_TAKEN');
    }
    return base;
  }

  // Ambil semua kandidat dalam satu query. Sebelumnya setiap suffix
  // melakukan round-trip DB sehingga collision tinggi dapat memperlambat
  // transaksi sampai puluhan query.
  const existingSlugs = await tx.$queryRaw<Array<{ slug: string; id_kompetisi: number }>>`
    SELECT slug, id_kompetisi
    FROM T_Kompetisi
    WHERE slug = ${base} OR slug LIKE ${`${base}-%`}
  `;
  const usedSlugs = new Set(
    existingSlugs.filter((row) => row.id_kompetisi !== excludeId).map((row) => row.slug),
  );

  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
    if (!usedSlugs.has(candidate)) {
      return candidate;
    }
  }

  return `${base}-${Date.now().toString(36)}`;
}

/**
 * Tambah atau ubah peluang lomba (T_Kompetisi) dari pintu Portal Kompres.
 * - Mengisi kolom teks `kategori` dari M_Kategori_Lomba agar kompatibel dengan web Sistem Informasi.
 * - Mencegah konflik edit bersamaan (dua pintu) dengan memeriksa updated_at.
 * - Urutan pemeriksaan: sesi → app_scope → izin → Zod.
 */
export async function saveOpportunity(
  rawInput: OpportunityInput,
): Promise<ActionResult<{ id_kompetisi: number; slug: string }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }

  const isUpdate = typeof rawInput.id_kompetisi === 'number' && rawInput.id_kompetisi > 0;
  const requiredPerm = isUpdate ? 'opportunities:update' : 'opportunities:create';
  if (!hasKompresDocumentAuthority(session) || !hasPermission(session.permissions, requiredPerm)) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat mengelola peluang lomba.',
    };
  }

  const parsed = opportunitySchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Isian peluang belum valid.';
    return { ok: false, error: first };
  }

  const data = parsed.data;
  const deadlineEpoch = witaDateEndToEpoch(data.deadline_date);
  const nowEpoch = Math.floor(Date.now() / 1000);
  const db = getDb();

  const kategoriRow = await db.m_Kategori_Lomba.findUnique({
    where: { id_kategori: data.id_kategori },
    select: { id_kategori: true, nama_kategori: true },
  });
  if (!kategoriRow) {
    return { ok: false, error: 'Kategori lomba yang dipilih tidak ditemukan.' };
  }

  const kompresDept = await db.m_Departemen.findFirst({
    where: { singkatan: 'KOMPRES' },
    select: { id_departemen: true },
  });

  try {
    const saved = await db.$transaction(async (tx) => {
      const slug = await resolveUniqueSlug(tx, data.slug, data.nama_kompetisi, data.id_kompetisi);

      if (data.id_kompetisi) {
        const existing = await tx.t_Kompetisi.findUnique({
          where: { id_kompetisi: data.id_kompetisi },
        });
        if (!existing) throw new Error('NOT_FOUND');

        if (
          data.expected_updated_at !== undefined &&
          existing.updated_at !== data.expected_updated_at
        ) {
          throw new Error('CONFLICT');
        }

        const tanggalPublish =
          existing.tanggal_publish ?? (data.status === 'published' ? nowEpoch : null);

        const updated = await tx.t_Kompetisi.update({
          where: { id_kompetisi: data.id_kompetisi },
          data: {
            nama_kompetisi: data.nama_kompetisi,
            slug,
            penyelenggara: data.penyelenggara,
            tipe: data.tipe,
            id_kategori: kategoriRow.id_kategori,
            kategori: kategoriRow.nama_kategori,
            tingkat: data.tingkat,
            jenis_peserta: data.jenis_peserta,
            deadline_pendaftaran: deadlineEpoch,
            tanggal_pelaksanaan: data.tanggal_pelaksanaan,
            deskripsi: data.deskripsi,
            link_pendaftaran: data.link_pendaftaran,
            link_panduan: data.link_panduan,
            link_poster: data.link_poster,
            status: data.status,
            tanggal_publish: tanggalPublish,
            diperbarui_oleh: session.idPerisai,
            updated_at: nowEpoch,
          },
        });

        await writeAuditLog({
          db: tx,
          session,
          aksi: 'UPDATE_OPPORTUNITY',
          entitas: 'kompetisi',
          idEntitas: updated.id_kompetisi,
          dataLama: {
            nama_kompetisi: existing.nama_kompetisi,
            slug: existing.slug,
            id_kategori: existing.id_kategori,
            tingkat: existing.tingkat,
            status: existing.status,
            deadline_pendaftaran: existing.deadline_pendaftaran,
          },
          dataBaru: {
            nama_kompetisi: updated.nama_kompetisi,
            slug: updated.slug,
            id_kategori: updated.id_kategori,
            tingkat: updated.tingkat,
            status: updated.status,
            deadline_pendaftaran: updated.deadline_pendaftaran,
          },
        });

        return updated;
      }

      const created = await tx.t_Kompetisi.create({
        data: {
          id_departemen: kompresDept?.id_departemen ?? null,
          nama_kompetisi: data.nama_kompetisi,
          slug,
          penyelenggara: data.penyelenggara,
          tipe: data.tipe,
          id_kategori: kategoriRow.id_kategori,
          kategori: kategoriRow.nama_kategori,
          tingkat: data.tingkat,
          jenis_peserta: data.jenis_peserta,
          deadline_pendaftaran: deadlineEpoch,
          tanggal_pelaksanaan: data.tanggal_pelaksanaan,
          deskripsi: data.deskripsi,
          link_pendaftaran: data.link_pendaftaran,
          link_panduan: data.link_panduan,
          link_poster: data.link_poster,
          status: data.status,
          tanggal_publish: data.status === 'published' ? nowEpoch : null,
          penulis_id: session.idPerisai,
          diperbarui_oleh: session.idPerisai,
          created_at: nowEpoch,
          updated_at: nowEpoch,
        },
      });

      await writeAuditLog({
        db: tx,
        session,
        aksi: 'CREATE_OPPORTUNITY',
        entitas: 'kompetisi',
        idEntitas: created.id_kompetisi,
        dataLama: null,
        dataBaru: {
          nama_kompetisi: created.nama_kompetisi,
          slug: created.slug,
          id_kategori: created.id_kategori,
          tingkat: created.tingkat,
          status: created.status,
          deadline_pendaftaran: created.deadline_pendaftaran,
        },
      });

      return created;
    });

    invalidateOpportunitiesCache();
    revalidatePath('/peluang');
    revalidatePath(`/peluang/${saved.slug}`);
    revalidatePath('/kompres/peluang');
    revalidatePath(`/kompres/peluang/${saved.id_kompetisi}`);
    revalidatePath('/');
    void notifyCmsRevalidate(saved.slug);

    return { ok: true, data: { id_kompetisi: saved.id_kompetisi, slug: saved.slug } };
  } catch (err: unknown) {
    if (isUniqueConstraintError(err)) {
      return {
        ok: false,
        error: 'Slug tersebut sudah dipakai peluang lain. Kosongkan slug atau gunakan teks lain.',
      };
    }
    if (err instanceof Error) {
      if (err.message === 'SLUG_TAKEN') {
        return {
          ok: false,
          error: 'Slug tersebut sudah dipakai peluang lain. Kosongkan slug atau gunakan teks lain.',
        };
      }
      if (err.message === 'NOT_FOUND') {
        return { ok: false, error: 'Data peluang tidak ditemukan. Muat ulang halaman.' };
      }
      if (err.message === 'CONFLICT') {
        return {
          ok: false,
          error:
            'Peluang ini baru saja diubah oleh pengguna lain. Muat ulang halaman untuk melihat versi terbaru sebelum menyimpan.',
        };
      }
    }
    throw err;
  }
}

/**
 * Hapus peluang lomba. Jika sudah dirujuk T_Partisipasi_Lomba, FK id_kompetisi menjadi NULL
 * (data laporan pengurus tetap utuh karena judul/kategori/tingkat sudah disalin saat lapor).
 */
export async function deleteOpportunity(
  idKompetisi: number,
): Promise<ActionResult<{ id_kompetisi: number }>> {
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, error: 'Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.' };
  }

  if (
    !hasKompresDocumentAuthority(session) ||
    !hasPermission(session.permissions, 'opportunities:delete')
  ) {
    return {
      ok: false,
      error: 'Hanya pengurus Departemen Kompetisi dan Prestasi yang dapat menghapus peluang lomba.',
    };
  }

  if (!Number.isInteger(idKompetisi) || idKompetisi <= 0) {
    return { ok: false, error: 'ID peluang tidak valid.' };
  }

  const db = getDb();
  const deleted = await db.$transaction(async (tx) => {
    const existing = await tx.t_Kompetisi.findUnique({
      where: { id_kompetisi: idKompetisi },
      include: { _count: { select: { T_Partisipasi_Lomba: true } } },
    });
    if (!existing) return null;

    await tx.t_Kompetisi.delete({ where: { id_kompetisi: idKompetisi } });

    await writeAuditLog({
      db: tx,
      session,
      aksi: 'DELETE_OPPORTUNITY',
      entitas: 'kompetisi',
      idEntitas: existing.id_kompetisi,
      dataLama: {
        nama_kompetisi: existing.nama_kompetisi,
        slug: existing.slug,
        linked_participations: existing._count.T_Partisipasi_Lomba,
      },
      dataBaru: { deleted: true },
    });

    return existing;
  });

  if (!deleted) {
    return { ok: false, error: 'Peluang tidak ditemukan atau sudah dihapus.' };
  }

  invalidateOpportunitiesCache();
  revalidatePath('/peluang');
  revalidatePath(`/peluang/${deleted.slug}`);
  revalidatePath('/kompres/peluang');
  revalidatePath('/');
  void notifyCmsRevalidate(deleted.slug);

  return { ok: true, data: { id_kompetisi: deleted.id_kompetisi } };
}

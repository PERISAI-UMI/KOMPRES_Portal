import { getDb } from '@perisai/db';
import type { CapaianStage } from './schema';

export interface CapaianListItem {
  id_capaian: number;
  kode: string;
  nama: string;
  tahap: CapaianStage;
  poin: number | null;
  sop_ref: string;
  is_v1: number;
  hanya_kategori_utama: number;
  urutan: number;
  is_active: number;
  updated_at: number;
  diperbaruiOlehNama: string | null;
  usageCount: number;
}

export async function listAllCapaian(): Promise<CapaianListItem[]> {
  const db = getDb();
  const rows = await db.m_Capaian_Lomba.findMany({
    orderBy: [{ urutan: 'asc' }, { id_capaian: 'asc' }],
    include: {
      M_Anggota: {
        select: { nama_lengkap: true },
      },
      _count: {
        select: { T_Partisipasi_Tahap: true },
      },
    },
  });

  return rows.map((row) => ({
    id_capaian: row.id_capaian,
    kode: row.kode,
    nama: row.nama,
    tahap: row.tahap as CapaianStage,
    poin: row.poin,
    sop_ref: row.sop_ref,
    is_v1: row.is_v1,
    hanya_kategori_utama: row.hanya_kategori_utama,
    urutan: row.urutan,
    is_active: row.is_active,
    updated_at: row.updated_at,
    diperbaruiOlehNama: row.M_Anggota?.nama_lengkap ?? null,
    usageCount: row._count.T_Partisipasi_Tahap,
  }));
}

export async function listActiveV1Capaian(tahap?: CapaianStage) {
  const db = getDb();
  return db.m_Capaian_Lomba.findMany({
    where: {
      is_active: 1,
      is_v1: 1,
      ...(tahap ? { tahap } : {}),
    },
    orderBy: [{ urutan: 'asc' }, { id_capaian: 'asc' }],
    select: {
      id_capaian: true,
      kode: true,
      nama: true,
      tahap: true,
      poin: true,
      sop_ref: true,
      hanya_kategori_utama: true,
    },
  });
}

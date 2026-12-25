import { and, asc, eq, getDb, M_Capaian_Lomba, sql } from '@perisai/db';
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

interface RawCapaianListRow {
  id_capaian: number | bigint;
  kode: string;
  nama: string;
  tahap: string;
  poin: number | bigint | null;
  sop_ref: string;
  is_v1: number | bigint;
  hanya_kategori_utama: number | bigint;
  urutan: number | bigint;
  is_active: number | bigint;
  updated_at: number | bigint;
  diperbarui_oleh_nama: string | null;
  usage_count: number | bigint;
}

export async function listAllCapaian(): Promise<CapaianListItem[]> {
  const db = getDb();
  const rows = await db.all<RawCapaianListRow>(sql`
    SELECT
      c.id_capaian,
      c.kode,
      c.nama,
      c.tahap,
      c.poin,
      c.sop_ref,
      c.is_v1,
      c.hanya_kategori_utama,
      c.urutan,
      c.is_active,
      c.updated_at,
      m.nama_lengkap AS diperbarui_oleh_nama,
      (SELECT COUNT(*) FROM T_Partisipasi_Tahap t WHERE t.id_capaian = c.id_capaian) AS usage_count
    FROM M_Capaian_Lomba c
    LEFT JOIN M_Anggota m ON m.id_perisai = c.diperbarui_oleh
    ORDER BY c.urutan ASC, c.id_capaian ASC
  `);

  return rows.map((row) => ({
    id_capaian: Number(row.id_capaian),
    kode: row.kode,
    nama: row.nama,
    tahap: row.tahap as CapaianStage,
    poin: row.poin !== null ? Number(row.poin) : null,
    sop_ref: row.sop_ref,
    is_v1: Number(row.is_v1),
    hanya_kategori_utama: Number(row.hanya_kategori_utama),
    urutan: Number(row.urutan),
    is_active: Number(row.is_active),
    updated_at: Number(row.updated_at),
    diperbaruiOlehNama: row.diperbarui_oleh_nama ?? null,
    usageCount: Number(row.usage_count),
  }));
}

export async function listActiveV1Capaian(tahap?: CapaianStage) {
  const db = getDb();
  const conditions = [eq(M_Capaian_Lomba.is_active, 1), eq(M_Capaian_Lomba.is_v1, 1)];
  if (tahap) conditions.push(eq(M_Capaian_Lomba.tahap, tahap));

  return db
    .select({
      id_capaian: M_Capaian_Lomba.id_capaian,
      kode: M_Capaian_Lomba.kode,
      nama: M_Capaian_Lomba.nama,
      tahap: M_Capaian_Lomba.tahap,
      poin: M_Capaian_Lomba.poin,
      sop_ref: M_Capaian_Lomba.sop_ref,
      hanya_kategori_utama: M_Capaian_Lomba.hanya_kategori_utama,
    })
    .from(M_Capaian_Lomba)
    .where(and(...conditions))
    .orderBy(asc(M_Capaian_Lomba.urutan), asc(M_Capaian_Lomba.id_capaian));
}

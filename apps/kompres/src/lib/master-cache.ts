import {
  and,
  asc,
  eq,
  getDb,
  isNull,
  M_Anggota,
  M_Departemen,
  M_Kategori_Lomba,
  M_Periode,
} from '@perisai/db';
import { cachedQuery, invalidateCache, invalidateCacheByPrefix } from './cache';

const MASTER_TTL_MS = 60_000;

export interface CachedActivePeriod {
  id_periode: number;
  nama_periode: string;
}

export interface CachedActiveCategory {
  id_kategori: number;
  nama_kategori: string;
  is_utama: number;
  urutan: number;
}

export interface CachedDepartment {
  id_departemen: number;
  nama_departemen: string;
  singkatan: string | null;
}

export interface CachedActiveMember {
  id_perisai: string;
  nama_lengkap: string;
  nim: string;
}

export function getActivePeriodCached(): Promise<CachedActivePeriod | null> {
  return cachedQuery('master:active-period', MASTER_TTL_MS, async () => {
    const db = getDb();
    const [row] = await db
      .select({ id_periode: M_Periode.id_periode, nama_periode: M_Periode.nama_periode })
      .from(M_Periode)
      .where(eq(M_Periode.is_active, 1))
      .limit(1);
    return row ?? null;
  });
}

export function listActiveCategoriesCached(): Promise<CachedActiveCategory[]> {
  return cachedQuery('master:categories:active', MASTER_TTL_MS, async () => {
    const db = getDb();
    return db
      .select({
        id_kategori: M_Kategori_Lomba.id_kategori,
        nama_kategori: M_Kategori_Lomba.nama_kategori,
        is_utama: M_Kategori_Lomba.is_utama,
        urutan: M_Kategori_Lomba.urutan,
      })
      .from(M_Kategori_Lomba)
      .where(eq(M_Kategori_Lomba.is_active, 1))
      .orderBy(asc(M_Kategori_Lomba.urutan), asc(M_Kategori_Lomba.nama_kategori));
  });
}

export function listActiveDepartmentsCached(): Promise<CachedDepartment[]> {
  return cachedQuery('master:departments:active', MASTER_TTL_MS, async () => {
    const db = getDb();
    return db
      .select({
        id_departemen: M_Departemen.id_departemen,
        nama_departemen: M_Departemen.nama_departemen,
        singkatan: M_Departemen.singkatan,
      })
      .from(M_Departemen)
      .where(eq(M_Departemen.is_active, 1))
      .orderBy(asc(M_Departemen.urutan));
  });
}

export function listActiveMembersCached(): Promise<CachedActiveMember[]> {
  return cachedQuery('master:members:active', MASTER_TTL_MS, async () => {
    const db = getDb();
    return db
      .select({
        id_perisai: M_Anggota.id_perisai,
        nama_lengkap: M_Anggota.nama_lengkap,
        nim: M_Anggota.nim,
      })
      .from(M_Anggota)
      .where(and(eq(M_Anggota.status, 'aktif'), isNull(M_Anggota.deleted_at)))
      .orderBy(asc(M_Anggota.nama_lengkap));
  });
}

export function invalidateCategoryCache(): void {
  invalidateCache('master:categories:active');
}

export function invalidateOpportunitiesCache(): void {
  invalidateCacheByPrefix('opportunities:');
}

export function invalidatePointsCache(): void {
  invalidateCacheByPrefix('points:leaderboard:');
}

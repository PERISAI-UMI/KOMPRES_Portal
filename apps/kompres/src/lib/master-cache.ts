import { getDb } from '@perisai/db';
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
    const row = await db.m_Periode.findFirst({
      where: { is_active: 1 },
      select: { id_periode: true, nama_periode: true },
    });
    return row ?? null;
  });
}

export function listActiveCategoriesCached(): Promise<CachedActiveCategory[]> {
  return cachedQuery('master:categories:active', MASTER_TTL_MS, async () => {
    const db = getDb();
    return db.m_Kategori_Lomba.findMany({
      where: { is_active: 1 },
      orderBy: [{ urutan: 'asc' }, { nama_kategori: 'asc' }],
      select: {
        id_kategori: true,
        nama_kategori: true,
        is_utama: true,
        urutan: true,
      },
    });
  });
}

export function listActiveDepartmentsCached(): Promise<CachedDepartment[]> {
  return cachedQuery('master:departments:active', MASTER_TTL_MS, async () => {
    const db = getDb();
    return db.m_Departemen.findMany({
      where: { is_active: 1 },
      orderBy: { urutan: 'asc' },
      select: {
        id_departemen: true,
        nama_departemen: true,
        singkatan: true,
      },
    });
  });
}

export function listActiveMembersCached(): Promise<CachedActiveMember[]> {
  return cachedQuery('master:members:active', MASTER_TTL_MS, async () => {
    const db = getDb();
    return db.m_Anggota.findMany({
      where: { status: 'aktif', deleted_at: null },
      orderBy: { nama_lengkap: 'asc' },
      select: {
        id_perisai: true,
        nama_lengkap: true,
        nim: true,
      },
    });
  });
}

export function invalidateCategoryCache(): void {
  invalidateCache('master:categories:active');
}

export function invalidateOpportunitiesCache(): void {
  invalidateCache('opportunities:selectable');
}

export function invalidatePointsCache(): void {
  invalidateCacheByPrefix('points:leaderboard:');
}

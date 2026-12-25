import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { APP_SCOPE, DEFAULT_SESSION_COOKIE } from '@perisai/auth';
import { eq, getDb, sql, T_Media } from '@perisai/db';
import { ALL_PERMISSIONS, hasPermission, type PermissionKey } from '@perisai/permissions';
import { getCached, invalidateCache, setCached } from '@/lib/cache';

const VALID_PERMISSIONS = new Set<string>(ALL_PERMISSIONS);

export const KOMPRES_ADMIN_ROLE = 'KOMPRES_ADMIN' as const;

export interface SessionUser {
  idSesi: string;
  idAkun: number;
  idPerisai: string;
  namaLengkap: string;
  email: string;
  roles: string[];
  permissions: PermissionKey[];
  /** Hanya pemegang role KOMPRES_ADMIN (Departemen KOMPRES) yang berwenang mengelola dokumen & ruang Kompres. */
  isKompresAdmin: boolean;
}

export function getSessionCookieName(): string {
  return process.env.SESSION_COOKIE_NAME?.trim() || DEFAULT_SESSION_COOKIE;
}

export function parseKompresPermissions(rawJsonList: (string | null)[]): PermissionKey[] {
  const granted = new Set<PermissionKey>();
  for (const raw of rawJsonList) {
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && VALID_PERMISSIONS.has(item)) {
            granted.add(item as PermissionKey);
          }
        }
      }
    } catch {
      // Abaikan JSON rusak pada satu role agar tidak menjatuhkan sesi valid lainnya
    }
  }
  return Array.from(granted);
}

const SESSION_CACHE_TTL_MS = 20_000;

interface RawSessionRoleRow {
  id_sesi: string;
  id_akun: number | bigint;
  id_perisai: string;
  nama_lengkap: string;
  email: string;
  expires_at: number | bigint;
  nama_role: string;
  permissions: string | null;
}

export function invalidateSessionCache(token: string): void {
  invalidateCache(`session:${token}`);
}

/**
 * Mengambil sesi terautentikasi untuk app_scope = 'kompres' dalam 1 kueri SQL JOIN
 * (menggantikan 5 kueri berurutan Prisma include) dengan cache LRU singkat 20 detik.
 * HANYA membaca role dengan modul = 'kompres' di M_Role sehingga role CMS/PSDM
 * tidak pernah memberikan otoritas otomatis di Portal Kompres.
 */
export const getCurrentSession = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(getSessionCookieName())?.value?.trim();
  if (!token) return null;

  const cacheKey = `session:${token}`;
  const cached = getCached<{ user: SessionUser; expiresAt: number }>(cacheKey);
  const nowEpoch = Math.floor(Date.now() / 1000);
  if (cached && cached.expiresAt > nowEpoch) {
    return cached.user;
  }

  const db = getDb();
  const rows = await db.all<RawSessionRoleRow>(sql`
    SELECT
      s.id_sesi,
      a.id_akun,
      m.id_perisai,
      m.nama_lengkap,
      m.email,
      s.expires_at,
      r.nama_role,
      r.permissions
    FROM T_Sesi s
    JOIN M_Akun a ON a.id_akun = s.id_akun
    JOIN M_Anggota m ON m.id_perisai = a.id_perisai
    JOIN T_Akun_Role ar ON ar.id_akun = a.id_akun
    JOIN M_Role r ON r.id_role = ar.id_role
    WHERE s.token = ${token}
      AND s.app_scope = ${APP_SCOPE}
      AND s.expires_at > ${nowEpoch}
      AND a.is_active = 1
      AND m.status = 'aktif'
      AND m.deleted_at IS NULL
      AND r.modul = ${APP_SCOPE}
  `);

  const first = rows[0];
  if (!first) return null;

  const roles = Array.from(new Set(rows.map((r) => r.nama_role)));
  const permissions = parseKompresPermissions(rows.map((r) => r.permissions));
  const isKompresAdmin = roles.includes(KOMPRES_ADMIN_ROLE);

  const user: SessionUser = {
    idSesi: first.id_sesi,
    idAkun: Number(first.id_akun),
    idPerisai: first.id_perisai,
    namaLengkap: first.nama_lengkap,
    email: first.email,
    roles,
    permissions,
    isKompresAdmin,
  };

  setCached(cacheKey, { user, expiresAt: Number(first.expires_at) }, SESSION_CACHE_TTL_MS);
  return user;
});

export function getDefaultHomePath(session: SessionUser): string {
  if (session.isKompresAdmin && !hasPermission(session.permissions, 'kompres:self:read')) {
    return '/kompres';
  }
  if (hasPermission(session.permissions, 'kompres:self:read')) {
    return '/';
  }
  if (hasPermission(session.permissions, 'kompres:points:set')) {
    return '/psdm/penetapan-poin';
  }
  return '/masuk';
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getCurrentSession();
  if (!session) redirect('/masuk');
  return session;
}

export async function requirePermission(permission: PermissionKey): Promise<SessionUser> {
  const session = await requireSession();
  if (!hasPermission(session.permissions, permission)) {
    redirect(getDefaultHomePath(session));
  }
  return session;
}

/**
 * Penjagaan ketat: hanya pemegang role KOMPRES_ADMIN (Departemen KOMPRES)
 * yang memiliki otoritas mengelola dokumen, verifikasi, peluang, capaian, dan kategori.
 */
export function hasKompresDocumentAuthority(session: SessionUser): boolean {
  return session.isKompresAdmin && hasPermission(session.permissions, 'kompres:verify');
}

export async function canReadPrivateMedia(
  session: SessionUser,
  idMedia: string,
): Promise<{ allowed: boolean; canManage: boolean }> {
  if (hasKompresDocumentAuthority(session)) {
    return { allowed: true, canManage: true };
  }

  const db = getDb();
  const [media] = await db
    .select({ id_media: T_Media.id_media, diunggah_oleh: T_Media.diunggah_oleh })
    .from(T_Media)
    .where(eq(T_Media.id_media, idMedia))
    .limit(1);

  if (!media) return { allowed: false, canManage: false };

  // Pengunggah sendiri boleh membaca berkas yang diunggahnya (mis. saat masih di wizard)
  if (media.diunggah_oleh === session.idPerisai) {
    return { allowed: true, canManage: false };
  }

  // Pelapor, anggota tim, atau PSDM (untuk tahap menunggu penetapan poin)
  const linkedRows = await db.all<{
    id_pelapor: string | null;
    status_poin: string;
    is_member: number;
  }>(sql`
    SELECT
      pl.id_pelapor,
      pt.status_poin,
      EXISTS (
        SELECT 1 FROM T_Partisipasi_Anggota pa
        WHERE pa.id_partisipasi = pl.id_partisipasi
          AND pa.id_perisai = ${session.idPerisai}
      ) AS is_member
    FROM T_Partisipasi_Berkas pb
    JOIN T_Partisipasi_Tahap pt ON pt.id_tahap = pb.id_tahap
    JOIN T_Partisipasi_Lomba pl ON pl.id_partisipasi = pt.id_partisipasi
    WHERE pb.id_media = ${idMedia}
  `);

  for (const row of linkedRows) {
    if (row.id_pelapor === session.idPerisai || Number(row.is_member) === 1) {
      return { allowed: true, canManage: false };
    }
    if (
      hasPermission(session.permissions, 'kompres:points:set') &&
      row.status_poin === 'menunggu_penetapan'
    ) {
      return { allowed: true, canManage: false };
    }
  }

  return { allowed: false, canManage: false };
}

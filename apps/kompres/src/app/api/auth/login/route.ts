import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  APP_SCOPE,
  SESSION_TTL_SECONDS,
  generateSessionId,
  generateSessionToken,
  getSessionCookieOptions,
  hashPassword,
  normalizeLoginIdentifier,
  verifyPassword,
} from '@perisai/auth';
import { and, eq, getDb, M_Akun, M_Anggota, M_Role, sql, T_Akun_Role, T_Sesi } from '@perisai/db';
import { checkRateLimitAsync, getClientIp } from '@/lib/auth/rate-limit';
import {
  KOMPRES_ADMIN_ROLE,
  getDefaultHomePath,
  getSessionCookieName,
  parseKompresPermissions,
} from '@/lib/auth/session';
import { verifyTurnstileToken } from '@/lib/auth/turnstile';

export const dynamic = 'force-dynamic';

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Masukkan ID PERISAI atau email yang valid.'),
  password: z.string().min(1, 'Kata sandi wajib diisi.'),
  turnstileToken: z.string().optional(),
});

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 60_000;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = await checkRateLimitAsync(`login:${ip}`, LOGIN_LIMIT, LOGIN_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan masuk. Tunggu ${rate.retryAfterSeconds} detik lalu coba lagi.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds) },
      },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Format permintaan tidak valid. Muat ulang halaman lalu coba lagi.' },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Isian masuk tidak lengkap.';
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const turnstile = await verifyTurnstileToken(parsed.data.turnstileToken, ip);
  if (!turnstile.ok) {
    return NextResponse.json({ error: turnstile.error }, { status: 400 });
  }

  const normalized = normalizeLoginIdentifier(parsed.data.identifier);
  const db = getDb();

  let targetIdPerisai: string | null = null;
  if (normalized.type === 'prn') {
    targetIdPerisai = normalized.value;
  } else {
    const rows = await db.all<{ id_perisai: string }>(sql`
      SELECT id_perisai FROM M_Anggota WHERE LOWER(email) = ${normalized.value} LIMIT 1
    `);
    targetIdPerisai = rows[0]?.id_perisai ?? null;
  }

  const invalidCredentialsResponse = () =>
    NextResponse.json(
      { error: 'ID PERISAI/email atau kata sandi salah. Periksa kembali lalu coba lagi.' },
      { status: 401 },
    );

  if (!targetIdPerisai) {
    return invalidCredentialsResponse();
  }

  const [anggotaRow] = await db
    .select({
      id_perisai: M_Anggota.id_perisai,
      nama_lengkap: M_Anggota.nama_lengkap,
      email: M_Anggota.email,
      status: M_Anggota.status,
      deleted_at: M_Anggota.deleted_at,
      id_akun: M_Akun.id_akun,
      password_hash: M_Akun.password_hash,
      akun_is_active: M_Akun.is_active,
    })
    .from(M_Anggota)
    .innerJoin(M_Akun, eq(M_Akun.id_perisai, M_Anggota.id_perisai))
    .where(eq(M_Anggota.id_perisai, targetIdPerisai))
    .limit(1);

  if (!anggotaRow) {
    return invalidCredentialsResponse();
  }

  const verifyResult = await verifyPassword(parsed.data.password, anggotaRow.password_hash);
  if (!verifyResult.valid) {
    return invalidCredentialsResponse();
  }

  if (
    anggotaRow.akun_is_active !== 1 ||
    anggotaRow.status !== 'aktif' ||
    anggotaRow.deleted_at !== null
  ) {
    return NextResponse.json(
      {
        error:
          'Akun atau status keanggotaan tidak aktif. Hubungi PSDM atau Kompres untuk mengaktifkan akun.',
      },
      { status: 403 },
    );
  }

  // Hanya role modul 'kompres' yang berlaku di portal ini (role CMS/PSDM tidak memberi otoritas)
  const kompresRoles = await db
    .select({
      nama_role: M_Role.nama_role,
      permissions: M_Role.permissions,
    })
    .from(T_Akun_Role)
    .innerJoin(M_Role, eq(M_Role.id_role, T_Akun_Role.id_role))
    .where(and(eq(T_Akun_Role.id_akun, anggotaRow.id_akun), eq(M_Role.modul, APP_SCOPE)));

  if (kompresRoles.length === 0) {
    return NextResponse.json(
      {
        error:
          'Akun ini belum terdaftar pada Portal Kompres. Hubungi Departemen Kompetisi dan Prestasi.',
      },
      { status: 403 },
    );
  }

  const nowEpoch = Math.floor(Date.now() / 1000);
  const newPasswordHash = verifyResult.needsRehash
    ? await hashPassword(parsed.data.password)
    : undefined;

  const idSesi = generateSessionId();
  const token = generateSessionToken();
  const expiresAt = nowEpoch + SESSION_TTL_SECONDS;
  const userAgent = request.headers.get('user-agent')?.slice(0, 255) ?? null;

  await db.batch([
    db
      .update(M_Akun)
      .set({
        last_login: nowEpoch,
        updated_at: nowEpoch,
        ...(newPasswordHash ? { password_hash: newPasswordHash } : {}),
      })
      .where(eq(M_Akun.id_akun, anggotaRow.id_akun)),
    db.insert(T_Sesi).values({
      id_sesi: idSesi,
      id_akun: anggotaRow.id_akun,
      token,
      ip_address: ip,
      user_agent: userAgent,
      expires_at: expiresAt,
      app_scope: APP_SCOPE,
      updated_at: nowEpoch,
    }),
  ]);

  const roles = kompresRoles.map((r) => r.nama_role);
  const permissions = parseKompresPermissions(kompresRoles.map((r) => r.permissions));
  const redirectTo = getDefaultHomePath({
    idSesi,
    idAkun: anggotaRow.id_akun,
    idPerisai: anggotaRow.id_perisai,
    namaLengkap: anggotaRow.nama_lengkap,
    email: anggotaRow.email,
    roles,
    permissions,
    isKompresAdmin: roles.includes(KOMPRES_ADMIN_ROLE),
  });

  const response = NextResponse.json({ ok: true, redirectTo });
  response.cookies.set(
    getSessionCookieName(),
    token,
    getSessionCookieOptions(process.env.NODE_ENV === 'production'),
  );
  return response;
}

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
import { getDb } from '@perisai/db';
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
    const rows = await db.$queryRaw<Array<{ id_perisai: string }>>`
      SELECT id_perisai FROM M_Anggota WHERE LOWER(email) = ${normalized.value} LIMIT 1
    `;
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

  const anggota = await db.m_Anggota.findUnique({
    where: { id_perisai: targetIdPerisai },
    include: {
      M_Akun: {
        include: {
          T_Akun_Role: {
            include: {
              M_Role: true,
            },
          },
        },
      },
    },
  });

  if (!anggota || !anggota.M_Akun) {
    return invalidCredentialsResponse();
  }

  const akun = anggota.M_Akun;
  const verifyResult = await verifyPassword(parsed.data.password, akun.password_hash);
  if (!verifyResult.valid) {
    return invalidCredentialsResponse();
  }

  if (akun.is_active !== 1 || anggota.status !== 'aktif' || anggota.deleted_at !== null) {
    return NextResponse.json(
      {
        error:
          'Akun atau status keanggotaan tidak aktif. Hubungi PSDM atau Kompres untuk mengaktifkan akun.',
      },
      { status: 403 },
    );
  }

  // Hanya role modul 'kompres' yang berlaku di portal ini (role CMS/PSDM tidak memberi otoritas)
  const kompresRoles = akun.T_Akun_Role.map((ar) => ar.M_Role).filter(
    (role) => role.modul === APP_SCOPE,
  );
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

  await db.$transaction([
    db.m_Akun.update({
      where: { id_akun: akun.id_akun },
      data: {
        last_login: nowEpoch,
        updated_at: nowEpoch,
        ...(newPasswordHash ? { password_hash: newPasswordHash } : {}),
      },
    }),
    db.t_Sesi.create({
      data: {
        id_sesi: idSesi,
        id_akun: akun.id_akun,
        token,
        ip_address: ip,
        user_agent: userAgent,
        expires_at: expiresAt,
        app_scope: APP_SCOPE,
        updated_at: nowEpoch,
      },
    }),
  ]);

  const roles = kompresRoles.map((r) => r.nama_role);
  const permissions = parseKompresPermissions(kompresRoles.map((r) => r.permissions));
  const redirectTo = getDefaultHomePath({
    idSesi,
    idAkun: akun.id_akun,
    idPerisai: anggota.id_perisai,
    namaLengkap: anggota.nama_lengkap,
    email: anggota.email,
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

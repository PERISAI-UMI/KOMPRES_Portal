import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { APP_SCOPE, getSessionCookieOptions } from '@perisai/auth';
import { and, eq, getDb, T_Sesi } from '@perisai/db';
import { getSessionCookieName, invalidateSessionCache } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function POST() {
  const cookieName = getSessionCookieName();
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value?.trim();

  if (token) {
    invalidateSessionCache(token);
    const db = getDb();
    await db.delete(T_Sesi).where(and(eq(T_Sesi.token, token), eq(T_Sesi.app_scope, APP_SCOPE)));
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookieName, '', {
    ...getSessionCookieOptions(process.env.NODE_ENV === 'production'),
    maxAge: 0,
  });
  return response;
}
